import type { Database } from "@/integrations/supabase/types";
import { SupabaseService } from "./supabase-service";
import { ValidationService, type RuleConfig, type RuleType, type ValidationStatus } from "./validation-service";
import { getOpenAIClient } from "./openai-client";

type ValidationRuleStatus = Database["public"]["Enums"]["validation_rule_status"];
type ValidationRuleRow = Database["public"]["Tables"]["validation_rules"]["Row"];
type ValidationCategoryRow = Database["public"]["Tables"]["validation_categories"]["Row"];

type SeverityLevel = "critical" | "high" | "medium" | "low" | "info";

interface ModelCategory {
  key?: string;
  name: string;
  description?: string | null;
  sort_order?: number | null;
}

interface ModelMetadata extends Record<string, unknown> {
  severity?: SeverityLevel;
  rationale?: string;
  recommended_action?: string;
  related_fields?: string[];
  references?: string[];
}

interface ModelRuleResponse {
  name: string;
  description: string;
  category: ModelCategory;
  rule_type: RuleType;
  rule_config: string | Record<string, unknown>;
  status?: ValidationRuleStatus;
  metadata?: ModelMetadata;
  created_by?: string | null;
  updated_by?: string | null;
}

interface AuthorRuleOptions {
  activateImmediately?: boolean;
  createdBy?: string;
  updatedBy?: string;
}

export interface RuleAuthoringResult {
  rule: ValidationRuleRow;
  category: ValidationCategoryRow;
  created: boolean;
  normalizedConfig: RuleConfig;
  raw: ModelRuleResponse;
}

const AVAILABLE_FIELDS: Array<{ field: string; description: string }> = [
  { field: "company_id", description: "UUID of the selected company" },
  { field: "status", description: "Current quote status (auto-accept, flag-review, auto-fail, draft)" },
  { field: "total_value", description: "Total deal value as a number" },
  { field: "discount_percentage", description: "Discount percentage applied to the quote" },
  { field: "quantity", description: "Primary quantity or license count" },
  { field: "product_family", description: "Primary product family identifier" },
  { field: "primary_sku", description: "Primary SKU for the quote" },
  { field: "unit_of_measure", description: "Unit of measure for the quote (e.g., seats, licenses)" },
  { field: "currency", description: "Currency code tied to the quote" },
  { field: "list_price", description: "List price for the quote" },
  { field: "net_price", description: "Net price after discount" },
  { field: "probability", description: "Close probability percentage" },
  { field: "close_date", description: "Target close date" },
  { field: "term_length", description: "Length of contract term" },
  { field: "data_residency", description: "Data residency requirements" },
  { field: "master_terms", description: "Master terms identifier" },
  { field: "companies.industry", description: "Industry of the associated company" },
  { field: "companies.region", description: "Region of the associated company" },
  { field: "segment", description: "Segment of the quote" },
  { field: "creation_status", description: "Approval workflow status" },
];

const RULE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    name: { type: "string", description: "Short, unique rule name" },
    description: { type: "string", description: "What the rule validates" },
    category: {
      type: "object",
      additionalProperties: false,
      properties: {
        name: {
          type: "string",
          description: "Human readable category name"
        }
      },
      required: ["name"]
    },
    rule_type: {
      type: "string",
      enum: [
        "presence",
        "all_presence",
        "numeric_min",
        "numeric_thresholds",
        "value_match",
        "multi_numeric_min"
      ]
    },
    rule_config: {
      type: "string",
      description: "JSON object representing the rule configuration that matches the rule_type"
    },
    status: {
      type: "string",
      enum: ["draft", "active", "archived"],
      description: "Lifecycle status for the rule"
    },
  },
  required: ["name", "description", "category", "rule_type", "rule_config", "status"],
};

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .trim();

  return base.length > 0 ? base : `category-${Date.now()}`;
}

function isRuleType(value: string): value is RuleType {
  return [
    "presence",
    "all_presence",
    "numeric_min",
    "numeric_thresholds",
    "value_match",
    "multi_numeric_min",
  ].includes(value as RuleType);
}

function normalizeStatusValue(value: unknown, fallback: ValidationStatus = "warning"): ValidationStatus {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["passed", "pass", "success", "ok", "acceptable"].includes(normalized)) {
      return "passed";
    }
    if (["failed", "fail", "error", "critical", "block", "invalid"].includes(normalized)) {
      return "failed";
    }
    if (["warning", "warn", "caution", "attention", "review", "needs_review", "flag"].includes(normalized)) {
      return "warning";
    }
  }
  return fallback;
}

function sanitizeRuleConfig(ruleType: RuleType, config: Record<string, unknown>): Record<string, unknown> {
  const working: Record<string, unknown> = Array.isArray(config)
    ? { value: config }
    : { ...config };

  if (ruleType === "numeric_thresholds") {
    if (!working.field_path) {
      if (typeof working.field === "string") {
        working.field_path = working.field;
      } else if (Array.isArray(working.field_paths) && working.field_paths.length > 0) {
        const candidate = working.field_paths[0];
        if (typeof candidate === "string") {
          working.field_path = candidate;
        }
      }
    }

    if (!Array.isArray(working.thresholds) && Array.isArray(working.threshold)) {
      working.thresholds = working.threshold;
    }

    if (Array.isArray(working.thresholds)) {
      working.thresholds = working.thresholds.map((threshold, index) => {
        if (typeof threshold !== "object" || threshold === null) {
          console.warn(`numeric_thresholds.thresholds[${index}] is not an object; coercing to default warning threshold.`);
          return {
            status: "warning",
            message: "Threshold triggered",
          };
        }

        const entry = { ...threshold } as Record<string, unknown>;
        entry.status = normalizeStatusValue(entry.status, "warning");
        if (!entry.message) {
          entry.message = "Threshold triggered";
        }
        return entry;
      });
    }
  }

  if (ruleType === "presence" || ruleType === "all_presence") {
    if (!Array.isArray(working.field_paths) && typeof working.field_path === "string") {
      working.field_paths = [working.field_path];
    }
  }

  if (ruleType === "value_match") {
    if (!working.field_path && typeof working.field === "string") {
      working.field_path = working.field;
    }

    if (!Array.isArray(working.cases)) {
      const normalizedCases: Record<string, unknown>[] = [];
      let rawCases =
        working.cases !== undefined
          ? working.cases
          : working["case"] ??
            working["case_value"] ??
            working["case_values"] ??
            working["matches"];

      if (typeof rawCases === "string") {
        const trimmed = rawCases.trim();
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
          try {
            rawCases = JSON.parse(trimmed) as unknown;
          } catch (error) {
            console.warn("Failed to parse value_match cases string as JSON", error);
          }
        }
      }

      if (Array.isArray(rawCases)) {
        (rawCases as unknown[]).forEach((value) => {
          if (value && typeof value === "object" && !Array.isArray(value)) {
            normalizedCases.push({ ...(value as Record<string, unknown>) });
          } else if (value !== undefined && value !== null) {
            normalizedCases.push({
              equals: value as string | number | boolean,
              status: normalizeStatusValue(working.status, "warning"),
              message: typeof working.message === "string" ? working.message : "Case triggered",
            });
          }
        });
      } else if (rawCases && typeof rawCases === "object") {
        const record = rawCases as Record<string, unknown>;
        const hasExplicitCaseShape =
          "equals" in record || "status" in record || "message" in record;

        if (hasExplicitCaseShape) {
          normalizedCases.push(record);
        } else {
          Object.entries(record).forEach(([equalsKey, value]) => {
            if (value && typeof value === "object" && !Array.isArray(value)) {
              normalizedCases.push({
                equals: equalsKey,
                ...(value as Record<string, unknown>),
              });
            } else {
              let message = "Case triggered";
              if (typeof value === "string") {
                const trimmed = value.trim().toLowerCase();
                if (!["passed", "failed", "warning"].includes(trimmed)) {
                  message = value;
                }
              }

              normalizedCases.push({
                equals: equalsKey,
                status: normalizeStatusValue(value, "warning"),
                message,
              });
            }
          });
        }
      } else if (rawCases !== undefined && rawCases !== null) {
        normalizedCases.push({
          equals: rawCases as string | number | boolean,
          status: normalizeStatusValue(working.status, "warning"),
          message: typeof working.message === "string" ? working.message : "Case triggered",
        });
      }

      if (
        normalizedCases.length === 0 &&
        (working.equals !== undefined ||
          working.value !== undefined ||
          working.target !== undefined ||
          working.match !== undefined)
      ) {
        const equalsValue =
          working.equals ?? working.value ?? working.target ?? working.match;
        normalizedCases.push({
          equals: equalsValue as string | number | boolean,
          status: normalizeStatusValue(working.status, "warning"),
          message: typeof working.message === "string" ? working.message : "Case triggered",
        });
      }

      if (normalizedCases.length > 0) {
        working.cases = normalizedCases;
      } else if (!Array.isArray(working.cases)) {
        console.warn("value_match rule did not provide any cases; defaulting to empty list.");
        working.cases = [];
      }
    }

    if (Array.isArray(working.cases)) {
      working.cases = working.cases.map((caseEntry, index) => {
        if (typeof caseEntry !== "object" || caseEntry === null) {
          console.warn(`value_match.cases[${index}] is invalid; creating default warning case.`);
          return {
            equals: null,
            status: "warning",
            message: "Case triggered",
          };
        }
        const entry = { ...caseEntry } as Record<string, unknown>;
        entry.status = normalizeStatusValue(entry.status, "warning");
        if (!entry.message) {
          entry.message = "Case triggered";
        }
        if (
          entry.equals === undefined &&
          (typeof entry.value === "string" || typeof entry.value === "number" || typeof entry.value === "boolean")
        ) {
          entry.equals = entry.value;
        }
        return entry;
      });
    }
  }

  return working;
}

export class RuleAuthoringAgent {
  static async createRuleFromText(
    instruction: string,
    options?: AuthorRuleOptions
  ): Promise<RuleAuthoringResult> {
    if (!instruction || instruction.trim().length === 0) {
      throw new Error("Instruction text is required");
    }

    const categories = await SupabaseService.getValidationCategories();
    const categorySummary = categories
      .map((category) => `- ${category.name} (key: ${category.key})`)
      .join("\n");

    const completion = await getOpenAIClient().chat.completions.create({
      model: "gpt-5",
      messages: [
        {
          role: "system",
          content: [
            "You are a validation rule authoring assistant.",
            "Transform natural language policy statements into structured validation rule configurations.",
            "Allowed rule types: presence, all_presence, numeric_min, numeric_thresholds, value_match, multi_numeric_min.",
            "Each rule must include clear pass/fail/warning messaging and reference data fields available in the quote data model.",
            "Use the existing categories when possible. Categories currently defined:",
            categorySummary,
            "For messages include helpful tokens like {{value}}, {{missing}}, or {{threshold}}.",
            "When recommending numeric thresholds include rationale in metadata.rationale.",
            "Default status should be 'draft' unless explicitly instructed otherwise.",
            "Only reference fields from this list:",
            AVAILABLE_FIELDS.map((field) => `- ${field.field}: ${field.description}`).join("\n"),
            "Return data using the provided JSON schema without additional commentary."
          ].join("\n")
        },
        {
          role: "user",
          content: instruction.trim()
        }
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "rule_authoring",
          schema: RULE_SCHEMA,
          strict: true
        }
      }
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new Error("OpenAI response did not contain content");
    }

    let parsed: ModelRuleResponse;
    try {
      parsed = JSON.parse(content) as ModelRuleResponse;
    } catch (error) {
      throw new Error(`Failed to parse model output: ${(error as Error).message}`);
    }

    if (!isRuleType(parsed.rule_type)) {
      throw new Error(`Unsupported rule type returned by model: ${parsed.rule_type}`);
    }

    let parsedRuleConfig: Record<string, unknown>;
    if (typeof parsed.rule_config === "string") {
      try {
        parsedRuleConfig = JSON.parse(parsed.rule_config) as Record<string, unknown>;
      } catch (error) {
        throw new Error(`Failed to parse rule_config JSON: ${(error as Error).message}`);
      }
    } else {
      parsedRuleConfig = parsed.rule_config;
    }

    let parsedMetadata: Record<string, unknown> | undefined;
    if (typeof parsed.metadata === "string") {
      try {
        parsedMetadata = JSON.parse(parsed.metadata) as Record<string, unknown>;
      } catch (error) {
        throw new Error(`Failed to parse metadata JSON: ${(error as Error).message}`);
      }
    } else if (parsed.metadata) {
      parsedMetadata = parsed.metadata;
    }

    const sanitizedConfig = sanitizeRuleConfig(parsed.rule_type, parsedRuleConfig);

    const normalizedConfig = ValidationService.normalizeRuleDefinition(
      parsed.rule_type,
      sanitizedConfig
    );

    const categoryKey = slugify(parsed.category.name);
    const categoryRecord = await SupabaseService.ensureValidationCategoryByKey(
      categoryKey,
      parsed.category.name,
      null,
      null
    );

    const targetStatus: ValidationRuleStatus = options?.activateImmediately
      ? "active"
      : parsed.status ?? "draft";

    const metadata: Record<string, unknown> = {
      ...(parsedMetadata ?? {}),
    };

    if (!("severity" in metadata) && options?.activateImmediately) {
      metadata.severity = "high" as SeverityLevel;
    }

    const createdBy =
      (typeof parsedMetadata?.created_by === "string" ? parsedMetadata.created_by : undefined) ??
      parsed.created_by ??
      options?.createdBy ??
      "RuleAuthoringAgent";

    const updatedBy =
      (typeof parsedMetadata?.updated_by === "string" ? parsedMetadata.updated_by : undefined) ??
      parsed.updated_by ??
      options?.updatedBy ??
      "RuleAuthoringAgent";

    const normalizedConfigJson = JSON.parse(
      JSON.stringify(normalizedConfig)
    ) as Record<string, unknown>;

    const metadataJson = JSON.parse(JSON.stringify(metadata)) as Record<string, unknown>;

    const existingRule = await SupabaseService.getValidationRuleByName(parsed.name);

    const basePayload = {
      description: parsed.description,
      category_id: categoryRecord.id,
      rule_type: parsed.rule_type,
      rule_config: normalizedConfigJson,
      metadata: metadataJson,
      status: targetStatus,
      created_by: createdBy,
      updated_by: updatedBy,
    } as const;

    let record: ValidationRuleRow;
    let created = false;

    if (existingRule) {
      record = await SupabaseService.updateValidationRule(existingRule.id, {
        name: parsed.name,
        ...basePayload,
      });
    } else {
      record = await SupabaseService.createValidationRule({
        name: parsed.name,
        ...basePayload,
      });
      created = true;
    }

    await ValidationService.clearRuleCache();

    return {
      rule: record,
      category: categoryRecord,
      created,
      normalizedConfig,
      raw: parsed,
    };
  }
}
