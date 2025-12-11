import { SupabaseService } from "./supabase-service";

export type ValidationStatus = "passed" | "failed" | "warning";

export interface ValidationCheck {
  name: string;
  status: ValidationStatus;
  message: string;
}

export interface ValidationCategory {
  [categoryName: string]: ValidationCheck[];
}

export interface QuoteData {
  id: string;
  status: string;
  total_value?: number | string | null;
  discount_percentage?: number | string | null;
  quantity?: number | string | null;
  product_family?: string | null;
  primary_sku?: string | null;
  industry?: string | null;
  region?: string | null;
  currency?: string | null;
  list_price?: number | string | null;
  net_price?: number | string | null;
  unit_of_measure?: string | null;
  term_length?: string | null;
  close_date?: string | null;
  probability?: number | string | null;
  opportunity_type?: string | null;
  company_id?: string | null;
  account_executive_id?: string | null;
  data_residency?: string | null;
  master_terms?: string | null;
  companies?: {
    name?: string | null;
    industry?: string | null;
    region?: string | null;
    segment?: string | null;
  } | null;
}

type PresenceRuleConfig = {
  check: "presence";
  field_paths: string[];
  status_if_present: ValidationStatus;
  status_if_missing: ValidationStatus;
  message_if_present: string;
  message_if_missing: string;
};

type AllPresenceRuleConfig = {
  check: "all_presence";
  field_paths: string[];
  status_if_all_present: ValidationStatus;
  status_if_missing: ValidationStatus;
  message_if_all_present: string;
  message_if_missing: string;
};

type NumericMinRuleConfig = {
  check: "numeric_min";
  field_path: string;
  min: number;
  inclusive?: boolean;
  status_if_met: ValidationStatus;
  status_if_below: ValidationStatus;
  message_if_met: string;
  message_if_below: string;
  value_format?: "number" | "currency" | "percentage";
  currency_field_path?: string;
  unit_field_path?: string;
};

type NumericThreshold = {
  min?: number;
  max?: number;
  inclusive_min?: boolean;
  inclusive_max?: boolean;
  status: ValidationStatus;
  message: string;
};

type NumericThresholdRuleConfig = {
  check: "numeric_thresholds";
  field_path: string;
  thresholds: NumericThreshold[];
  default?: {
    status: ValidationStatus;
    message: string;
  };
  value_format?: "number" | "currency" | "percentage";
  currency_field_path?: string;
  unit_field_path?: string;
};

type ValueMatchRuleConfig = {
  check: "value_match";
  field_path: string;
  cases: Array<{
    equals: string | number | boolean;
    status: ValidationStatus;
    message: string;
  }>;
  default?: {
    status: ValidationStatus;
    message: string;
  };
};

type MultiNumericMinRuleConfig = {
  check: "multi_numeric_min";
  field_paths: string[];
  min: number;
  inclusive?: boolean;
  status_if_met: ValidationStatus;
  status_if_below: ValidationStatus;
  message_if_met: string;
  message_if_below: string;
  value_format?: "currency_pair" | "number";
  currency_field_path?: string;
};

export type RuleConfig =
  | PresenceRuleConfig
  | AllPresenceRuleConfig
  | NumericMinRuleConfig
  | NumericThresholdRuleConfig
  | ValueMatchRuleConfig
  | MultiNumericMinRuleConfig;

export type RuleType = RuleConfig['check'];

interface ValidationCategoryMeta {
  id: string;
  name: string;
  key?: string | null;
  description?: string | null;
  sortOrder: number;
}

interface SupabaseValidationRule {
  id: string;
  name: string;
  description: string | null;
  rule_type: string;
  rule_config: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  status: string;
  validation_categories?: {
    id: string;
    key: string | null;
    name: string;
    description: string | null;
    sort_order: number | null;
  } | null;
}

interface ParsedValidationRule {
  id: string;
  name: string;
  description?: string | null;
  config: RuleConfig;
  ruleType: RuleConfig["check"];
  category: ValidationCategoryMeta;
  metadata: Record<string, unknown> | null;
  orderIndex: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;

export class ValidationService {
  private static rulesCache: ParsedValidationRule[] | null = null;
  private static cacheExpiresAt = 0;

  static async generateValidationResults(
    quote: QuoteData,
    options?: { forceRefreshRules?: boolean }
  ): Promise<ValidationCategory> {
    const rules = await this.getActiveRules(options?.forceRefreshRules ?? false);

    const categoryMap = new Map<string, { meta: ValidationCategoryMeta; checks: ValidationCheck[] }>();

    rules.forEach((rule) => {
      const evaluation = this.evaluateRule(rule, quote);
      const existing = categoryMap.get(rule.category.name);

      if (existing) {
        existing.checks.push(evaluation);
      } else {
        categoryMap.set(rule.category.name, {
          meta: rule.category,
          checks: [evaluation],
        });
      }
    });

    const sortedCategories = Array.from(categoryMap.values()).sort((a, b) => {
      if (a.meta.sortOrder === b.meta.sortOrder) {
        return a.meta.name.localeCompare(b.meta.name);
      }
      return a.meta.sortOrder - b.meta.sortOrder;
    });

    const results: ValidationCategory = {};
    sortedCategories.forEach(({ meta, checks }) => {
      results[meta.name] = checks;
    });

    return results;
  }

  static calculateQuoteStatus(validationResults: ValidationCategory): "auto-accept" | "flag-review" | "auto-fail" {
    let hasFailures = false;
    let hasWarnings = false;

    Object.values(validationResults).forEach((category) => {
      category.forEach((check) => {
        if (check.status === "failed") {
          hasFailures = true;
        } else if (check.status === "warning") {
          hasWarnings = true;
        }
      });
    });

    if (hasFailures) {
      return "auto-fail";
    }

    if (hasWarnings) {
      return "flag-review";
    }

    return "auto-accept";
  }

  static async updateQuoteStatus(quoteId: string, validationResults: ValidationCategory): Promise<void> {
    const calculatedStatus = this.calculateQuoteStatus(validationResults);
    const summary = this.getValidationSummary(validationResults);
    
    const { error } = await SupabaseService.updateQuoteStatus(
      quoteId,
      calculatedStatus,
      summary.passed,
      summary.total
    );
    
    if (error) {
      console.error("Error updating quote status:", error);
      throw error;
    }
  }

  static async updateAllQuoteStatuses(): Promise<void> {
    console.log("🔍 ValidationService - Starting bulk status update for all quotes");
    
    try {
      // Force refresh the rules cache to ensure we have the latest rules
      await this.clearRuleCache();
      
      const allQuotes = await SupabaseService.getAllQuotesServerSide();
      console.log(`🔍 ValidationService - Found ${allQuotes.length} quotes to update`);
      
      let updatedCount = 0;
      let errorCount = 0;
      
      for (const quote of allQuotes) {
        try {
          const fullQuoteData = await SupabaseService.getQuoteById(quote.id);
          if (!fullQuoteData) {
            console.warn(`Quote ${quote.id} not found, skipping`);
            continue;
          }
          
          const validationResults = await this.generateValidationResults(fullQuoteData, { forceRefreshRules: false });
          const calculatedStatus = this.calculateQuoteStatus(validationResults);
          const summary = this.getValidationSummary(validationResults);
          
          // Always update ALL quotes to ensure totals are consistent across all quotes
          console.log(`🔍 Updating quote ${quote.id}: ${fullQuoteData.status}→${calculatedStatus}, validations=${summary.passed}/${summary.total}`);
          await SupabaseService.updateQuoteStatus(
            quote.id,
            calculatedStatus,
            summary.passed,
            summary.total
          );
          updatedCount++;
        } catch (error) {
          console.error(`Error updating quote ${quote.id}:`, error);
          errorCount++;
        }
      }
      
      console.log(
        `🔍 ValidationService - Bulk update complete: ${updatedCount} updated, ${errorCount} errors`
      );
    } catch (error) {
      console.error("Error in bulk status update:", error);
      throw error;
    }
  }

  static getValidationSummary(validationResults: ValidationCategory): {
    total: number;
    passed: number;
    failed: number;
    warnings: number;
    passRate: number;
  } {
    let total = 0;
    let passed = 0;
    let failed = 0;
    let warnings = 0;

    Object.values(validationResults).forEach((category) => {
      category.forEach((check) => {
        total++;
        switch (check.status) {
          case "passed":
            passed++;
            break;
          case "failed":
            failed++;
            break;
          case "warning":
            warnings++;
            break;
        }
      });
    });

    return {
      total,
      passed,
      failed,
      warnings,
      passRate: total > 0 ? Math.round((passed / total) * 100) : 0,
    };
  }

  static async clearRuleCache(): Promise<void> {
    this.rulesCache = null;
    this.cacheExpiresAt = 0;
  }

  private static async getActiveRules(forceRefresh: boolean): Promise<ParsedValidationRule[]> {
    const now = Date.now();
    if (!forceRefresh && this.rulesCache && now < this.cacheExpiresAt) {
      return this.rulesCache;
    }

    const rawRules = await SupabaseService.getActiveValidationRules();
    const parsedRules: ParsedValidationRule[] = [];

    rawRules.forEach((rule, index) => {
      try {
        const parsed = this.parseRuleRecord(rule, index);
        if (parsed) {
          parsedRules.push(parsed);
        }
      } catch (error) {
        console.error(`Failed to parse validation rule ${rule.name ?? rule.id}:`, error);
      }
    });

    this.rulesCache = parsedRules;
    this.cacheExpiresAt = now + CACHE_TTL_MS;

    return parsedRules;
  }

  private static parseRuleRecord(rule: SupabaseValidationRule, orderIndex: number): ParsedValidationRule | null {
    if (!rule.validation_categories) {
      console.warn(`Validation rule ${rule.id} is missing a category and will be skipped.`);
      return null;
    }

    const categoryMeta: ValidationCategoryMeta = {
      id: rule.validation_categories.id,
      key: rule.validation_categories.key,
      name: rule.validation_categories.name,
      description: rule.validation_categories.description,
      sortOrder: rule.validation_categories.sort_order ?? Number.MAX_SAFE_INTEGER,
    };

    const config = this.normalizeRuleConfig(rule.rule_config, rule.rule_type);

    return {
      id: rule.id,
      name: rule.name,
      description: rule.description,
      config,
      ruleType: config.check,
      category: categoryMeta,
      metadata: rule.metadata,
      orderIndex,
    };
  }

  private static normalizeRuleConfig(
    rawConfig: Record<string, unknown> | null,
    fallbackType: string
  ): RuleConfig {
    const config = (rawConfig ?? {}) as Record<string, unknown>;
    const checkType = (config["check"] ?? fallbackType) as RuleConfig["check"];

    switch (checkType) {
      case "presence":
        return this.assertPresenceConfig(config);
      case "all_presence":
        return this.assertAllPresenceConfig(config);
      case "numeric_min":
        return this.assertNumericMinConfig(config);
      case "numeric_thresholds":
        return this.assertNumericThresholdConfig(config);
      case "value_match":
        return this.assertValueMatchConfig(config);
      case "multi_numeric_min":
        return this.assertMultiNumericMinConfig(config);
      default:
        throw new Error(`Unsupported validation rule type: ${checkType}`);
    }
  }

  static normalizeRuleDefinition(ruleType: string, rawConfig: unknown): RuleConfig {
    const configObject =
      rawConfig && typeof rawConfig === "object" && !Array.isArray(rawConfig)
        ? (rawConfig as Record<string, unknown>)
        : {};

    return this.normalizeRuleConfig(configObject, ruleType);
  }

  private static assertPresenceConfig(config: Record<string, unknown>): PresenceRuleConfig {
    const fieldPaths = this.ensureStringArray(config.field_paths, "presence.field_paths");
    return {
      check: "presence",
      field_paths: fieldPaths,
      status_if_present: this.ensureValidationStatus(config.status_if_present, "presence.status_if_present"),
      status_if_missing: this.ensureValidationStatus(config.status_if_missing, "presence.status_if_missing"),
      message_if_present: this.ensureString(config.message_if_present, "presence.message_if_present"),
      message_if_missing: this.ensureString(config.message_if_missing, "presence.message_if_missing"),
    };
  }

  private static assertAllPresenceConfig(config: Record<string, unknown>): AllPresenceRuleConfig {
    const fieldPaths = this.ensureStringArray(config.field_paths, "all_presence.field_paths");
    return {
      check: "all_presence",
      field_paths: fieldPaths,
      status_if_all_present: this.ensureValidationStatus(
        config.status_if_all_present,
        "all_presence.status_if_all_present"
      ),
      status_if_missing: this.ensureValidationStatus(
        config.status_if_missing,
        "all_presence.status_if_missing"
      ),
      message_if_all_present: this.ensureString(
        config.message_if_all_present,
        "all_presence.message_if_all_present"
      ),
      message_if_missing: this.ensureString(config.message_if_missing, "all_presence.message_if_missing"),
    };
  }

  private static assertNumericMinConfig(config: Record<string, unknown>): NumericMinRuleConfig {
    return {
      check: "numeric_min",
      field_path: this.ensureString(config.field_path, "numeric_min.field_path"),
      min: this.ensureNumber(config.min, "numeric_min.min"),
      inclusive: config.inclusive === undefined ? true : Boolean(config.inclusive),
      status_if_met: this.ensureValidationStatus(config.status_if_met, "numeric_min.status_if_met"),
      status_if_below: this.ensureValidationStatus(
        config.status_if_below,
        "numeric_min.status_if_below"
      ),
      message_if_met: this.ensureString(config.message_if_met, "numeric_min.message_if_met"),
      message_if_below: this.ensureString(config.message_if_below, "numeric_min.message_if_below"),
      value_format: this.ensureOptionalStringLiteral(
        config.value_format,
        ["number", "currency", "percentage"],
        "numeric_min.value_format"
      ),
      currency_field_path: this.ensureOptionalString(
        config.currency_field_path,
        "numeric_min.currency_field_path"
      ),
      unit_field_path: this.ensureOptionalString(config.unit_field_path, "numeric_min.unit_field_path"),
    };
  }

  private static assertNumericThresholdConfig(
    config: Record<string, unknown>
  ): NumericThresholdRuleConfig {
    const rawThresholds = this.ensureArray(config.thresholds, "numeric_thresholds.thresholds");
    const thresholds: NumericThreshold[] = rawThresholds.map((threshold, index) => {
      const thresholdRecord = threshold as Record<string, unknown>;
      return {
        min: thresholdRecord.min === undefined ? undefined : this.ensureNumber(thresholdRecord.min, `numeric_thresholds.thresholds[${index}].min`),
        max: thresholdRecord.max === undefined ? undefined : this.ensureNumber(thresholdRecord.max, `numeric_thresholds.thresholds[${index}].max`),
        inclusive_min: thresholdRecord.inclusive_min === undefined ? true : Boolean(thresholdRecord.inclusive_min),
        inclusive_max: thresholdRecord.inclusive_max === undefined ? true : Boolean(thresholdRecord.inclusive_max),
        status: this.ensureValidationStatus(
          thresholdRecord.status,
          `numeric_thresholds.thresholds[${index}].status`
        ),
        message: this.ensureString(
          thresholdRecord.message,
          `numeric_thresholds.thresholds[${index}].message`
        ),
      };
    });
    const defaultConfig = this.ensureOptionalRecord(
      config.default,
      "numeric_thresholds.default"
    );

    const defaultThreshold = defaultConfig
      ? {
          status: this.ensureValidationStatus(
            defaultConfig["status"],
            "numeric_thresholds.default.status"
          ),
          message: this.ensureString(
            defaultConfig["message"],
            "numeric_thresholds.default.message"
          ),
        }
      : undefined;

    return {
      check: "numeric_thresholds",
      field_path: this.ensureString(config.field_path, "numeric_thresholds.field_path"),
      thresholds,
      default: defaultThreshold,
      value_format: this.ensureOptionalStringLiteral(
        config.value_format,
        ["number", "currency", "percentage"],
        "numeric_thresholds.value_format"
      ),
      currency_field_path: this.ensureOptionalString(
        config.currency_field_path,
        "numeric_thresholds.currency_field_path"
      ),
      unit_field_path: this.ensureOptionalString(
        config.unit_field_path,
        "numeric_thresholds.unit_field_path"
      ),
    };
  }

  private static assertValueMatchConfig(config: Record<string, unknown>): ValueMatchRuleConfig {
    const casesArray = this.ensureArray(config.cases, "value_match.cases");
    const cases = casesArray.map((entry, index) => {
      const record = entry as Record<string, unknown>;
      return {
        equals: record.equals as string | number | boolean,
        status: this.ensureValidationStatus(record.status, `value_match.cases[${index}].status`),
        message: this.ensureString(record.message, `value_match.cases[${index}].message`),
      };
    });
    const defaultConfig = this.ensureOptionalRecord(
      config.default,
      "value_match.default"
    );

    const defaultCase = defaultConfig
      ? {
          status: this.ensureValidationStatus(
            defaultConfig["status"],
            "value_match.default.status"
          ),
          message: this.ensureString(
            defaultConfig["message"],
            "value_match.default.message"
          ),
        }
      : undefined;

    return {
      check: "value_match",
      field_path: this.ensureString(config.field_path, "value_match.field_path"),
      cases,
      default: defaultCase,
    };
  }

  private static assertMultiNumericMinConfig(
    config: Record<string, unknown>
  ): MultiNumericMinRuleConfig {
    return {
      check: "multi_numeric_min",
      field_paths: this.ensureStringArray(config.field_paths, "multi_numeric_min.field_paths"),
      min: this.ensureNumber(config.min, "multi_numeric_min.min"),
      inclusive: config.inclusive === undefined ? true : Boolean(config.inclusive),
      status_if_met: this.ensureValidationStatus(
        config.status_if_met,
        "multi_numeric_min.status_if_met"
      ),
      status_if_below: this.ensureValidationStatus(
        config.status_if_below,
        "multi_numeric_min.status_if_below"
      ),
      message_if_met: this.ensureString(
        config.message_if_met,
        "multi_numeric_min.message_if_met"
      ),
      message_if_below: this.ensureString(
        config.message_if_below,
        "multi_numeric_min.message_if_below"
      ),
      value_format: this.ensureOptionalStringLiteral(
        config.value_format,
        ["currency_pair", "number"],
        "multi_numeric_min.value_format"
      ),
      currency_field_path: this.ensureOptionalString(
        config.currency_field_path,
        "multi_numeric_min.currency_field_path"
      ),
    };
  }

  private static evaluateRule(rule: ParsedValidationRule, quote: QuoteData): ValidationCheck {
    try {
      // Check if rule has conditional metadata that requires mixed products
      const metadata = rule.metadata;
      if (metadata && typeof metadata === "object" && metadata.requires_mixed_products === true) {
        const hasMultipleProducts = this.hasMultipleProducts(quote);
        if (!hasMultipleProducts) {
          // Rule doesn't apply - return passed
          return {
            name: rule.name,
            status: "passed",
            message: metadata.skip_message as string || "Rule does not apply to single-product quotes",
          };
        }
      }

      switch (rule.ruleType) {
        case "presence":
          return this.evaluatePresenceRule(rule, quote);
        case "all_presence":
          return this.evaluateAllPresenceRule(rule, quote);
        case "numeric_min":
          return this.evaluateNumericMinRule(rule, quote);
        case "numeric_thresholds":
          return this.evaluateNumericThresholdRule(rule, quote);
        case "value_match":
          return this.evaluateValueMatchRule(rule, quote);
        case "multi_numeric_min":
          return this.evaluateMultiNumericMinRule(rule, quote);
        default:
          throw new Error(`Unsupported rule type: ${rule.ruleType}`);
      }
    } catch (error) {
      console.error(`Validation rule evaluation failed for ${rule.name}:`, error);
      return {
        name: rule.name,
        status: "warning",
        message: "Validation rule is misconfigured and could not be evaluated",
      };
    }
  }

  private static hasMultipleProducts(quote: QuoteData): boolean {
    // Check if product_family contains multiple products (separated by '+')
    const productFamily = quote.product_family;
    if (!productFamily || typeof productFamily !== "string") {
      return false;
    }
    
    // Split by '+' and check if we have multiple non-empty products
    const products = productFamily.split("+").map(p => p.trim()).filter(p => p.length > 0);
    return products.length > 1;
  }

  private static evaluatePresenceRule(rule: ParsedValidationRule, quote: QuoteData): ValidationCheck {
    const config = rule.config as PresenceRuleConfig;
    const value = this.getFirstAvailableValue(quote, config.field_paths);
    const hasValue = this.hasValue(value);
    const displayValue = this.formatAnyValue(value);

    const status = hasValue ? config.status_if_present : config.status_if_missing;
    const messageTemplate = hasValue ? config.message_if_present : config.message_if_missing;
    const message = this.applyTemplate(messageTemplate, { value: displayValue });

    return {
      name: rule.name,
      status,
      message,
    };
  }

  private static evaluateAllPresenceRule(rule: ParsedValidationRule, quote: QuoteData): ValidationCheck {
    const config = rule.config as AllPresenceRuleConfig;
    const missingFields: string[] = [];

    config.field_paths.forEach((path) => {
      const value = this.getValueFromPath(quote, path);
      if (!this.hasValue(value)) {
        missingFields.push(path);
      }
    });

    const isComplete = missingFields.length === 0;
    const status = isComplete ? config.status_if_all_present : config.status_if_missing;
    const messageTemplate = isComplete
      ? config.message_if_all_present
      : this.applyTemplate(config.message_if_missing, {
          missing: missingFields.map((item) => item.split(".").pop() ?? item).join(", "),
        });

    return {
      name: rule.name,
      status,
      message: messageTemplate,
    };
  }

  private static evaluateNumericMinRule(rule: ParsedValidationRule, quote: QuoteData): ValidationCheck {
    const config = rule.config as NumericMinRuleConfig;
    const rawValue = this.getValueFromPath(quote, config.field_path);
    const value = this.coerceNumber(rawValue);
    const hasValue = value !== null && value !== undefined && !Number.isNaN(value);

    const inclusive = config.inclusive !== false;
    const passes = hasValue
      ? inclusive
        ? value! >= config.min
        : value! > config.min
      : false;

    const formattedValue = this.formatNumericValue(
      value,
      config.value_format,
      quote,
      config.currency_field_path,
      config.unit_field_path
    );

    const status = passes ? config.status_if_met : config.status_if_below;
    const messageTemplate = passes ? config.message_if_met : config.message_if_below;
    const message = this.applyTemplate(messageTemplate, { value: formattedValue });

    return {
      name: rule.name,
      status,
      message,
    };
  }

  private static evaluateNumericThresholdRule(
    rule: ParsedValidationRule,
    quote: QuoteData
  ): ValidationCheck {
    const config = rule.config as NumericThresholdRuleConfig;
    const rawValue = this.getValueFromPath(quote, config.field_path);
    const value = this.coerceNumber(rawValue);

    const formattedValue = this.formatNumericValue(
      value,
      config.value_format,
      quote,
      config.currency_field_path,
      config.unit_field_path
    );

    const matchedThreshold = config.thresholds.find((threshold) =>
      this.matchesThreshold(value, threshold)
    );

    const target = matchedThreshold ?? config.default;

    if (!target) {
      return {
        name: rule.name,
        status: "warning",
        message: "No matching threshold configured for this value",
      };
    }

    const message = this.applyTemplate(target.message, { value: formattedValue });

    return {
      name: rule.name,
      status: target.status,
      message,
    };
  }

  private static evaluateValueMatchRule(rule: ParsedValidationRule, quote: QuoteData): ValidationCheck {
    const config = rule.config as ValueMatchRuleConfig;
    const rawValue = this.getValueFromPath(quote, config.field_path);

    const matchingCase = config.cases.find((caseEntry) =>
      this.compareValues(rawValue, caseEntry.equals)
    );

    const target = matchingCase ?? config.default;

    if (!target) {
      return {
        name: rule.name,
        status: "warning",
        message: "No matching case configured",
      };
    }

    const displayValue = this.formatAnyValue(rawValue);
    const message = this.applyTemplate(target.message, { value: displayValue });

    return {
      name: rule.name,
      status: target.status,
      message,
    };
  }

  private static evaluateMultiNumericMinRule(
    rule: ParsedValidationRule,
    quote: QuoteData
  ): ValidationCheck {
    const config = rule.config as MultiNumericMinRuleConfig;
    const values = config.field_paths.map((path) => this.coerceNumber(this.getValueFromPath(quote, path)));
    const inclusive = config.inclusive !== false;

    const passes = values.every((value) => {
      if (value === null || Number.isNaN(value)) {
        return false;
      }
      return inclusive ? value >= config.min : value > config.min;
    });

    let formattedValue = "";
    if (config.value_format === "currency_pair") {
      const currencyCode = this.getValueFromPath(quote, config.currency_field_path ?? "") as string | undefined;
      formattedValue = values
        .map((value) => this.formatNumericValue(value, "currency", quote, config.currency_field_path))
        .join(" / ");
      if (!formattedValue.trim()) {
        formattedValue = this.formatNumericValue(
          values[0],
          "currency",
          quote,
          config.currency_field_path
        );
      }
      if (!formattedValue.trim() && currencyCode) {
        formattedValue = `${currencyCode} values unavailable`;
      }
    } else {
      formattedValue = values.map((value) => this.formatNumericValue(value, "number", quote)).join(" / ");
    }

    const status = passes ? config.status_if_met : config.status_if_below;
    const messageTemplate = passes ? config.message_if_met : config.message_if_below;
    const message = this.applyTemplate(messageTemplate, { value: formattedValue });

    return {
      name: rule.name,
      status,
      message,
    };
  }

  private static matchesThreshold(value: number | null, threshold: NumericThreshold): boolean {
    if (value === null || Number.isNaN(value)) {
      return false;
    }

    if (threshold.min !== undefined) {
      const inclusiveMin = threshold.inclusive_min !== false;
      if (inclusiveMin) {
        if (value < threshold.min) {
          return false;
        }
      } else if (value <= threshold.min) {
        return false;
      }
    }

    if (threshold.max !== undefined) {
      const inclusiveMax = threshold.inclusive_max !== false;
      if (inclusiveMax) {
        if (value > threshold.max) {
          return false;
        }
      } else if (value >= threshold.max) {
        return false;
      }
    }

    return true;
  }

  private static compareValues(value: unknown, target: string | number | boolean): boolean {
    if (typeof target === "string") {
      if (typeof value !== "string") {
        return false;
      }
      return value.toLowerCase() === target.toLowerCase();
    }

    if (typeof target === "number") {
      const numericValue = this.coerceNumber(value);
      if (numericValue === null) {
        return false;
      }
      return numericValue === target;
    }

    return Boolean(value) === target;
  }

  private static formatNumericValue(
    value: number | null,
    format: NumericMinRuleConfig["value_format"] | NumericThresholdRuleConfig["value_format"] | undefined,
    quote: QuoteData,
    currencyFieldPath?: string,
    unitFieldPath?: string
  ): string {
    if (value === null || Number.isNaN(value)) {
      return "N/A";
    }

    switch (format) {
      case "currency": {
        const currency = currencyFieldPath
          ? (this.getValueFromPath(quote, currencyFieldPath) as string | undefined)
          : quote.currency ?? "USD";
        return this.formatCurrency(value, currency ?? "USD");
      }
      case "percentage":
        return `${value}%`;
      case "number": {
        const formatted = value.toLocaleString();
        if (unitFieldPath) {
          const unit = this.getValueFromPath(quote, unitFieldPath) as string | null;
          if (unit) {
            return `${formatted} ${unit}`;
          }
        }
        return formatted;
      }
      default:
        return value.toLocaleString();
    }
  }

  private static formatCurrency(value: number, currency: string): string {
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
      }).format(value);
    } catch {
      return `${currency} ${value.toLocaleString()}`;
    }
  }

  private static formatAnyValue(value: unknown): string {
    if (value === null || value === undefined) {
      return "N/A";
    }

    if (typeof value === "number") {
      return value.toLocaleString();
    }

    if (typeof value === "string") {
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : "N/A";
    }

    if (typeof value === "boolean") {
      return value ? "Yes" : "No";
    }

    return String(value);
  }

  private static getFirstAvailableValue(source: QuoteData, fieldPaths: string[]): unknown {
    for (const path of fieldPaths) {
      const value = this.getValueFromPath(source, path);
      if (this.hasValue(value)) {
        return value;
      }
    }
    return undefined;
  }

  private static getValueFromPath(source: unknown, path: string): unknown {
    if (source === null || source === undefined || !path) {
      return undefined;
    }

    if (typeof source !== "object") {
      return undefined;
    }

    return path.split(".").reduce<unknown>((current, key) => {
      if (current === null || current === undefined) {
        return undefined;
      }

      if (typeof current !== "object") {
        return undefined;
      }

      return (current as Record<string, unknown>)[key];
    }, source);
  }

  private static hasValue(value: unknown): boolean {
    if (value === null || value === undefined) {
      return false;
    }

    if (typeof value === "string") {
      return value.trim().length > 0;
    }

    return true;
  }

  private static coerceNumber(value: unknown): number | null {
    if (value === null || value === undefined) {
      return null;
    }

    if (typeof value === "number") {
      return Number.isNaN(value) ? null : value;
    }

    if (typeof value === "string") {
      const parsed = Number(value);
      return Number.isNaN(parsed) ? null : parsed;
    }

    return null;
  }

  private static applyTemplate(template: string, context: Record<string, string>): string {
    return template.replace(/{{\s*([^}]+)\s*}}/g, (_, key) => {
      const trimmedKey = String(key).trim();
      return context[trimmedKey] ?? "";
    });
  }

  private static ensureString(value: unknown, context: string): string {
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
    if (value != null) {
      const converted = String(value).trim();
      if (converted.length > 0) {
        console.warn(`${context} expected string, coerced value '${value}' to '${converted}'.`);
        return converted;
      }
    }
    throw new Error(`${context} must be a non-empty string`);
  }

  private static ensureOptionalString(value: unknown, context: string): string | undefined {
    if (value === null || value === undefined) {
      return undefined;
    }
    if (typeof value !== "string") {
      throw new Error(`${context} must be a string when provided`);
    }
    return value;
  }

  private static ensureNumber(value: unknown, context: string): number {
    if (typeof value === "number") {
      return value;
    }

    if (typeof value === "string") {
      const parsed = Number(value);
      if (!Number.isNaN(parsed)) {
        return parsed;
      }
    }

    throw new Error(`${context} must be a number`);
  }

  private static ensureArray(value: unknown, context: string): unknown[] {
    if (!Array.isArray(value)) {
      throw new Error(`${context} must be an array`);
    }
    return value;
  }

  private static ensureStringArray(value: unknown, context: string): string[] {
    const array = this.ensureArray(value, context);
    return array.map((item, index) => {
      if (typeof item !== "string") {
        throw new Error(`${context}[${index}] must be a string`);
      }
      return item;
    });
  }

  private static ensureOptionalRecord(
    value: unknown,
    context: string
  ): Record<string, unknown> | undefined {
    if (value === null || value === undefined) {
      return undefined;
    }

    if (typeof value === "object" && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }

    throw new Error(`${context} must be an object`);
  }

  private static ensureValidationStatus(value: unknown, context: string): ValidationStatus {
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

      console.warn(`Unknown validation status '${value}' for ${context}, defaulting to 'warning'.`);
      return "warning";
    }

    if (value === "passed" || value === "failed" || value === "warning") {
      return value;
    }

    console.warn(`Non-string validation status for ${context}, defaulting to 'warning'.`, value);
    return "warning";
  }

  private static ensureOptionalStringLiteral<T extends string>(
    value: unknown,
    allowed: readonly T[],
    context: string
  ): T | undefined {
    if (value === null || value === undefined) {
      return undefined;
    }

    if (typeof value === "string" && (allowed as readonly string[]).includes(value)) {
      return value as T;
    }

    throw new Error(`${context} must be one of: ${allowed.join(", ")}`);
  }
}
