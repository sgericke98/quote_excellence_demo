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
    metadata: {
      type: ["object", "null"],
      additionalProperties: false,
      description: "Optional metadata including requires_mixed_products flag for conditional rules. Set to null if not applicable.",
      required: [
        "requires_mixed_products",
        "skip_message",
        "severity",
        "rationale",
        "recommended_action",
        "related_fields",
        "references"
      ],
      properties: {
        requires_mixed_products: {
          type: ["boolean", "null"],
          description: "Set to true if rule only applies when quote has multiple products (separated by '+'). Set to null if not applicable."
        },
        skip_message: {
          type: ["string", "null"],
          description: "Message to show when rule doesn't apply (e.g., for single-product quotes). Set to null if not applicable."
        },
        severity: {
          type: ["string", "null"],
          enum: ["critical", "high", "medium", "low", "info"],
          description: "Severity level. Set to null if not applicable."
        },
        rationale: {
          type: ["string", "null"],
          description: "Rationale for the rule. Set to null if not applicable."
        },
        recommended_action: {
          type: ["string", "null"],
          description: "Recommended action. Set to null if not applicable."
        },
        related_fields: {
          type: ["array", "null"],
          items: { type: "string" },
          description: "Related fields. Set to null if not applicable."
        },
        references: {
          type: ["array", "null"],
          items: { type: "string" },
          description: "References. Set to null if not applicable."
        }
      }
    },
  },
  required: ["name", "description", "category", "rule_type", "rule_config", "status", "metadata"],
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
      
      // Validate and fix threshold coverage
      // Check if there's a threshold with only min (no max) that flags values
      const thresholdsArray = working.thresholds as Array<Record<string, unknown>>;
      
      // If there's a threshold with only min that flags (warning/failed), ensure there's a max threshold for values below
      const onlyMinThreshold = thresholdsArray.find(
        (t) => t.min !== undefined && t.max === undefined
      );
      
      if (onlyMinThreshold) {
        const minValue = onlyMinThreshold.min as number;
        const minStatus = normalizeStatusValue(onlyMinThreshold.status, "warning");
        
        // If the min threshold is for flagging (warning/failed), add a max threshold for passing values below
        if (minStatus !== "passed") {
          // Check if there's already a threshold with max that would cover values <= minValue
          const hasMaxForBelow = thresholdsArray.some(
            (t) => {
              const tMax = t.max as number | undefined;
              const tStatus = normalizeStatusValue(t.status, "warning");
              // Check if there's a passing threshold with max >= minValue that would cover values below
              return tMax !== undefined && tMax >= minValue && tStatus === "passed";
            }
          );
          
          if (!hasMaxForBelow) {
            console.log(`🔧 Auto-fixing threshold coverage: Adding max threshold for values <= ${minValue}`);
            // Add the pass threshold first (so it's evaluated first), then the flag threshold
            working.thresholds = [
              {
                max: minValue,
                inclusive_max: true,
                status: "passed",
                message: `Value {{value}} is within acceptable limits (≤${minValue})`
              },
              ...thresholdsArray.map((t) => {
                // Make sure the min threshold is exclusive if it wasn't specified
                if (t.min !== undefined && t.max === undefined && t.inclusive_min === undefined) {
                  return { ...t, inclusive_min: false };
                }
                return t;
              })
            ];
          }
        }
      }
      
      // If there's a threshold with only max that flags, ensure there's a min threshold for values above
      const onlyMaxThreshold = thresholdsArray.find(
        (t) => t.max !== undefined && t.min === undefined
      );
      
      if (onlyMaxThreshold) {
        const maxValue = onlyMaxThreshold.max as number;
        const maxStatus = normalizeStatusValue(onlyMaxThreshold.status, "warning");
        
        // If the max threshold is for flagging, add a min threshold for passing values above
        if (maxStatus !== "passed") {
          // Check if there's already a threshold with min that would cover values >= maxValue
          const hasMinForAbove = thresholdsArray.some(
            (t) => {
              const tMin = t.min as number | undefined;
              const tStatus = normalizeStatusValue(t.status, "warning");
              // Check if there's a passing threshold with min <= maxValue that would cover values above
              return tMin !== undefined && tMin <= maxValue && tStatus === "passed";
            }
          );
          
          if (!hasMinForAbove) {
            console.log(`🔧 Auto-fixing threshold coverage: Adding min threshold for values > ${maxValue}`);
            // Keep existing thresholds first, then add the pass threshold for values above
            working.thresholds = [
              ...thresholdsArray.map((t) => {
                // Make sure the max threshold is exclusive if it wasn't specified
                if (t.max !== undefined && t.min === undefined && t.inclusive_max === undefined) {
                  return { ...t, inclusive_max: false };
                }
                return t;
              }),
              {
                min: maxValue,
                inclusive_min: false,
                status: "passed",
                message: `Value {{value}} is within acceptable limits (>${maxValue})`
              }
            ];
          }
        }
      }
      
      // Ensure default is set to 'passed' if no thresholds cover all cases
      if (!working.default) {
        const allThresholds = working.thresholds as Array<Record<string, unknown>>;
        const hasUnboundedThreshold = allThresholds.some(
          (t) => t.min === undefined || t.max === undefined
        );
        
        // If we don't have full coverage, set default to passed to avoid flagging everything
        if (!hasUnboundedThreshold) {
          working.default = {
            status: "passed",
            message: "Value {{value}} is within acceptable limits"
          };
        }
      }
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
            "CRITICAL: For numeric_thresholds rules, you MUST provide complete coverage:",
            "- If flagging values 'above X', you MUST also include a threshold for values <= X that returns 'passed' status",
            "- If flagging values 'below X', you MUST also include a threshold for values >= X that returns 'passed' status",
            "- Example: To flag discounts above 20%, create: [max:20 status:'passed'], [min:20 inclusive_min:false status:'warning']",
            "- NEVER create a threshold with only 'min' and no complementary 'max' threshold - this causes ALL values to be flagged",
            "CRITICAL: For conditional rules that apply ONLY when a quote has MULTIPLE PRODUCTS:",
            "- ANY rule mentioning 'mixed products', 'subscription with non-subscription', 'combined products', 'multiple products', 'product combinations', or similar MUST include metadata.requires_mixed_products: true",
            "- Keywords that indicate this: 'with', 'when combined', 'mixed', 'subscription products with', 'non-subscription products combined with'",
            "- These rules should ONLY apply when product_family contains multiple products separated by '+'",
            "- ALWAYS add: metadata: { requires_mixed_products: true, skip_message: 'Rule applies only to quotes with multiple products' }",
            "- Example: 'Do not allow subscription products with non-subscription products that have > 10% discount' MUST have metadata.requires_mixed_products: true",
            "- Without this flag, the rule will incorrectly apply to ALL quotes, not just mixed-product quotes",
            "- If the user prompt mentions ANY combination of product types (subscription/non-subscription, etc.), you MUST set requires_mixed_products: true",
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

    // Cache is automatically cleared by SupabaseService.updateValidationRule/createValidationRule

    return {
      rule: record,
      category: categoryRecord,
      created,
      normalizedConfig,
      raw: parsed,
    };
  }
}
