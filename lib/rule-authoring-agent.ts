import type { Database } from "@/integrations/supabase/types";
import { SupabaseService } from "./supabase-service";
import { ValidationService, type RuleConfig, type RuleType, type ValidationStatus } from "./validation-service";
import { getEnhancedOpenAIClient } from "./openai-client";
import { aiLogger } from './ai-logger';
import { aiSecurity } from './ai-security';
import { aiRateLimiter } from './ai-rate-limiter';
import { promptManager } from './prompt-manager';
import { aiAudit } from './ai-audit';
import { getAIConfig } from './ai-config';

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
    // Handle nested structure: { fields: [{ field: "...", thresholds: [...] }] }
    if (Array.isArray(working.fields) && working.fields.length > 0) {
      const firstField = working.fields[0];
      if (typeof firstField === 'object' && firstField !== null) {
        const fieldObj = firstField as Record<string, unknown>;
        if (typeof fieldObj.field === 'string' && fieldObj.field.trim().length > 0) {
          working.field_path = fieldObj.field.trim();
        }
        if (Array.isArray(fieldObj.thresholds)) {
          working.thresholds = fieldObj.thresholds;
        }
      }
    }
    
    if (!working.field_path) {
      if (typeof working.field === "string" && working.field.trim().length > 0) {
        working.field_path = working.field.trim();
      } else if (Array.isArray(working.field_paths) && working.field_paths.length > 0) {
        const candidate = working.field_paths[0];
        if (typeof candidate === "string" && candidate.trim().length > 0) {
          working.field_path = candidate.trim();
        }
      } else if (typeof working.field_name === "string" && working.field_name.trim().length > 0) {
        working.field_path = working.field_name.trim();
      }
      
      // If still no field_path, log warning and throw helpful error
      const fieldPathValue = working.field_path;
      if (!fieldPathValue || typeof fieldPathValue !== 'string' || fieldPathValue.trim().length === 0) {
        aiLogger.error('numeric_thresholds rule missing required field_path', undefined, {
          correlationId: aiLogger.getCorrelationId(),
          config: JSON.stringify(working).substring(0, 300),
        });
        throw new Error(
          `numeric_thresholds rule requires a field_path. ` +
          `Available fields: ${AVAILABLE_FIELDS.map(f => f.field).join(', ')}. ` +
          `Config received: ${JSON.stringify(working).substring(0, 200)}`
        );
      }
    }

    // Ensure thresholds is an array - try multiple possible field names
    if (!Array.isArray(working.thresholds)) {
      if (Array.isArray(working.threshold)) {
        working.thresholds = working.threshold;
      } else if (Array.isArray(working.thresholds_array)) {
        working.thresholds = working.thresholds_array;
      } else {
        // If no thresholds found, create an empty array (will be validated later)
        aiLogger.warn('numeric_thresholds rule missing thresholds array, creating empty array', {
          correlationId: aiLogger.getCorrelationId(),
          config: JSON.stringify(working).substring(0, 200),
        });
        working.thresholds = [];
      }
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
    options?: AuthorRuleOptions & {
      userId?: string;
      organizationId?: string;
      ipAddress?: string;
    }
  ): Promise<RuleAuthoringResult> {
    const startTime = Date.now();
    const correlationId = aiLogger.generateCorrelationId();
    const config = getAIConfig();
    const openai = getEnhancedOpenAIClient();

    if (!instruction || instruction.trim().length === 0) {
      throw new Error("Instruction text is required");
    }

    try {
      // Step 1: Security validation
      aiLogger.info('Validating rule authoring input security', {
        correlationId,
        operationType: 'rule_authoring',
      });

      const securityCheck = aiSecurity.validateInput(instruction, {
        allowPII: false,
        strictMode: false,
      });

      if (!securityCheck.safe) {
        const errorMessage = `Security validation failed: ${securityCheck.issues.map(i => i.message).join(', ')}`;
        const securityError = new Error(errorMessage);
        aiLogger.error(errorMessage, securityError, {
          correlationId,
          issues: securityCheck.issues,
        });
        
        if (securityCheck.sanitizedInput) {
          instruction = securityCheck.sanitizedInput;
          aiLogger.warn('Using sanitized input', {
            correlationId,
          });
        } else {
          throw new Error(errorMessage);
        }
      }

      // Step 2: Rate limiting
      const rateLimitResult = aiRateLimiter.checkRateLimit({
        userId: options?.userId,
        organizationId: options?.organizationId,
        ipAddress: options?.ipAddress,
      });

      if (!rateLimitResult.allowed) {
        const error = new Error(`Rate limit exceeded. Reset at: ${new Date(rateLimitResult.resetAt).toISOString()}`);
        aiLogger.error('Rate limit exceeded', error, {
          correlationId,
          remaining: rateLimitResult.remaining,
          limit: rateLimitResult.limit,
        });
        throw error;
      }

      // Step 3: Get categories and build prompt
      aiLogger.info('Fetching validation categories', {
        correlationId,
      });

      const categories = await SupabaseService.getValidationCategories();
      const categorySummary = categories
        .map((category) => `- ${category.name} (key: ${category.key})`)
        .join("\n");

      const availableFieldsText = AVAILABLE_FIELDS.map((field) => `- ${field.field}: ${field.description}`).join("\n");

      const systemPrompt = promptManager.getPrompt('rule_authoring_system', {
        categorySummary,
        availableFields: availableFieldsText,
      });

      // Step 4: Call OpenAI with structured outputs using enhanced client
      const ruleAuthoringModel = config.ruleAuthoringModel;
      aiLogger.info('Calling OpenAI API for rule authoring', {
        correlationId,
        model: ruleAuthoringModel,
      });

      const completion = await openai.createChatCompletion({
        model: ruleAuthoringModel,
        messages: [
          {
            role: "system",
            content: systemPrompt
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
      }, {
        useCache: true,
        useDeduplication: true,
        userId: options?.userId,
        organizationId: options?.organizationId,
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
        // Clean the JSON string - remove any trailing characters or markdown code blocks
        let cleanedConfig = parsed.rule_config.trim();
        
        // Remove markdown code blocks if present
        cleanedConfig = cleanedConfig.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
        
        // Try to extract JSON if it's embedded in other text
        // First try to find a complete JSON object or array
        let jsonMatch = cleanedConfig.match(/^(\{[\s\S]*\}|\[[\s\S]*\])/);
        
        if (!jsonMatch) {
          // Try to find JSON anywhere in the string
          jsonMatch = cleanedConfig.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
        }
        
        if (jsonMatch) {
          cleanedConfig = jsonMatch[0];
          
          // Try to fix incomplete JSON by finding the matching closing bracket/brace
          let openCount = 0;
          let closeCount = 0;
          let lastValidIndex = cleanedConfig.length;
          
          for (let i = 0; i < cleanedConfig.length; i++) {
            if (cleanedConfig[i] === '{' || cleanedConfig[i] === '[') {
              openCount++;
            } else if (cleanedConfig[i] === '}' || cleanedConfig[i] === ']') {
              closeCount++;
              if (closeCount === openCount) {
                lastValidIndex = i + 1;
                break;
              }
            }
          }
          
          // If we found a complete JSON structure, use only that part
          if (openCount === closeCount && lastValidIndex < cleanedConfig.length) {
            cleanedConfig = cleanedConfig.substring(0, lastValidIndex);
          } else if (openCount > closeCount) {
            // JSON is incomplete, try to close it
            const firstChar = cleanedConfig[0];
            const closingChar = firstChar === '[' ? ']' : '}';
            cleanedConfig = cleanedConfig + closingChar.repeat(openCount - closeCount);
          }
        }
        
        // Parse the cleaned JSON
        const parsedConfig = JSON.parse(cleanedConfig);
        
        // If it's an array, we might need to wrap it or handle it differently
        // For rule_config, we expect an object, so if we get an array, log a warning
        if (Array.isArray(parsedConfig)) {
          aiLogger.warn('rule_config is an array, expected object', {
            correlationId,
            ruleType: parsed.rule_type,
            arrayLength: parsedConfig.length,
          });
          // Try to convert array to object format if it looks like thresholds
          if (parsedConfig.length > 0 && typeof parsedConfig[0] === 'object' && parsedConfig[0] !== null && 'field' in parsedConfig[0]) {
            // This looks like a thresholds array, wrap it properly
            parsedRuleConfig = {
              field_path: (parsedConfig[0] as Record<string, unknown>).field || 'unknown',
              thresholds: parsedConfig,
            } as Record<string, unknown>;
          } else {
            parsedRuleConfig = { value: parsedConfig } as Record<string, unknown>;
          }
        } else {
          parsedRuleConfig = parsedConfig as Record<string, unknown>;
        }
        
        aiLogger.debug('Successfully parsed rule_config JSON', {
          correlationId,
          ruleType: parsed.rule_type,
        });
      } catch (error) {
        aiLogger.error('Failed to parse rule_config JSON', error as Error, {
          correlationId,
          ruleType: parsed.rule_type,
          rawRuleConfig: parsed.rule_config.substring(0, 500), // Log first 500 chars for debugging
        });
        
        // Try to provide a helpful error message
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new Error(
          `Failed to parse rule_config JSON: ${errorMessage}. ` +
          `Raw value (first 200 chars): ${parsed.rule_config.substring(0, 200)}`
        );
      }
    } else {
      parsedRuleConfig = parsed.rule_config;
    }

    let parsedMetadata: Record<string, unknown> | undefined;
    const metadataValue = parsed.metadata as string | Record<string, unknown> | null | undefined;
    if (metadataValue !== null && metadataValue !== undefined) {
      if (typeof metadataValue === "string") {
        const metadataString = metadataValue; // Store as string type
        try {
          // Clean the JSON string - remove any trailing characters or markdown code blocks
          let cleanedMetadata = metadataString.trim();
          
          // Remove markdown code blocks if present
          cleanedMetadata = cleanedMetadata.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
          
          // Try to extract JSON if it's embedded in other text
          const jsonMatch = cleanedMetadata.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            cleanedMetadata = jsonMatch[0];
          }
          
          // Parse the cleaned JSON
          parsedMetadata = JSON.parse(cleanedMetadata) as Record<string, unknown>;
          
          aiLogger.debug('Successfully parsed metadata JSON', {
            correlationId,
          });
        } catch (error) {
          aiLogger.error('Failed to parse metadata JSON', error as Error, {
            correlationId,
            rawMetadata: metadataString.substring(0, 500), // Log first 500 chars for debugging
          });
          
          // Try to provide a helpful error message
          const errorMessage = error instanceof Error ? error.message : String(error);
          throw new Error(
            `Failed to parse metadata JSON: ${errorMessage}. ` +
            `Raw value (first 200 chars): ${metadataString.substring(0, 200)}`
          );
        }
      } else {
        // It's already an object
        parsedMetadata = metadataValue as Record<string, unknown>;
      }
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

      // Extract token usage from completion
      const usage = completion.usage || {
        prompt_tokens: 0,
        completion_tokens: 0,
        total_tokens: 0,
      };

      const estimatedCost = aiLogger.calculateTokenCost(
        usage.prompt_tokens || 0,
        usage.completion_tokens || 0,
        ruleAuthoringModel
      );

      // Audit logging
      const outputText = JSON.stringify(parsed);
      const auditEntry = aiAudit.createAuditEntry(
        'rule_authoring',
        instruction,
        outputText,
        ruleAuthoringModel,
        {
          inputTokens: usage.prompt_tokens || 0,
          outputTokens: usage.completion_tokens || 0,
          totalTokens: usage.total_tokens || 0,
          estimatedCost,
        },
        true,
        {
          userId: options?.userId,
          organizationId: options?.organizationId,
          metadata: {
            ruleName: parsed.name,
            ruleType: parsed.rule_type,
            created,
          },
        }
      );
      await aiAudit.logOperation(auditEntry);

      const latency = Date.now() - startTime;

      // Log success
      aiLogger.info('Rule authoring completed successfully', {
        correlationId,
        ruleName: parsed.name,
        ruleType: parsed.rule_type,
        created,
        latency,
      }, {
        inputTokens: usage.prompt_tokens || 0,
        outputTokens: usage.completion_tokens || 0,
        totalTokens: usage.total_tokens || 0,
        estimatedCost,
      }, {
        latency,
        success: true,
      });

    return {
      rule: record,
      category: categoryRecord,
      created,
      normalizedConfig,
      raw: parsed,
    };
    } catch (error) {
      const latency = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // Audit log failure
      const auditEntry = aiAudit.createAuditEntry(
        'rule_authoring',
        instruction,
        null,
        config.ruleAuthoringModel,
        {
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          estimatedCost: 0,
        },
        false,
        {
          userId: options?.userId,
          organizationId: options?.organizationId,
          errorMessage,
        }
      );
      await aiAudit.logOperation(auditEntry);

      // Log error with context
      aiLogger.error('Rule authoring failed', error as Error, {
        correlationId,
        latency,
        instruction: instruction.substring(0, 100), // Log first 100 chars for debugging
      });

      // Re-throw with enhanced context
      if (error instanceof Error) {
        error.message = `Rule authoring failed: ${error.message}`;
        throw error;
      }
      throw new Error(`Rule authoring failed: ${errorMessage}`);
    }
  }
}
