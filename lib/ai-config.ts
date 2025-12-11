import { z } from 'zod';

/**
 * AI Configuration Schema
 * Validates and provides type-safe access to AI-related environment variables
 */
const AIConfigSchema = z.object({
  // Model Configuration
  model: z.string().default('gpt-5-mini'),
  ruleAuthoringModel: z.string().default('gpt-5.1'),
  fallbackModel: z.string().default('gpt-5-mini'),
  
  // Retry Configuration
  maxRetries: z.coerce.number().int().min(0).max(10).default(3),
  initialRetryDelay: z.coerce.number().int().min(100).default(1000),
  maxRetryDelay: z.coerce.number().int().min(1000).default(30000),
  retryMultiplier: z.coerce.number().min(1).max(5).default(2),
  
  // Timeout Configuration
  // Increased default timeout to 4 minutes (240000ms) to handle complex quote processing
  // This should be slightly less than the Next.js route maxDuration (300s = 5min)
  requestTimeout: z.coerce.number().int().min(1000).default(240000),
  connectionTimeout: z.coerce.number().int().min(1000).default(10000),
  
  // Circuit Breaker Configuration
  circuitBreakerThreshold: z.coerce.number().int().min(1).default(5),
  circuitBreakerWindow: z.coerce.number().int().min(1000).default(60000),
  circuitBreakerResetTimeout: z.coerce.number().int().min(1000).default(30000),
  
  // Rate Limiting Configuration
  rateLimitEnabled: z.coerce.boolean().default(true),
  rateLimitPerMinute: z.coerce.number().int().min(1).default(60),
  rateLimitPerHour: z.coerce.number().int().min(1).default(1000),
  rateLimitPerDay: z.coerce.number().int().min(1).default(10000),
  
  // Cost Control Configuration
  dailyCostLimit: z.coerce.number().min(0).default(100),
  monthlyCostLimit: z.coerce.number().min(0).default(3000),
  costAlertThreshold: z.coerce.number().min(0).max(1).default(0.8),
  
  // Caching Configuration
  cacheEnabled: z.coerce.boolean().default(true),
  cacheTTL: z.coerce.number().int().min(0).default(3600),
  cacheMaxSize: z.coerce.number().int().min(1).default(1000),
  
  // Security Configuration
  maxInputLength: z.coerce.number().int().min(1).default(10000),
  enablePromptInjectionDetection: z.coerce.boolean().default(true),
  enablePIIDetection: z.coerce.boolean().default(false),
  
  // Logging Configuration
  logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  enableStructuredLogging: z.coerce.boolean().default(true),
  enableAuditLogging: z.coerce.boolean().default(true),
  
  // Feature Flags
  enableFallbackModel: z.coerce.boolean().default(true),
  enableRequestDeduplication: z.coerce.boolean().default(true),
  enableTokenTracking: z.coerce.boolean().default(true),
  
  // Environment
  environment: z.enum(['development', 'staging', 'production']).default('development'),
});

export type AIConfig = z.infer<typeof AIConfigSchema>;

let cachedConfig: AIConfig | null = null;

/**
 * Get AI configuration from environment variables
 * Validates and caches the configuration
 */
export function getAIConfig(): AIConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const rawConfig = {
    model: process.env.OPENAI_MODEL,
    ruleAuthoringModel: process.env.OPENAI_RULE_AUTHORING_MODEL,
    fallbackModel: process.env.OPENAI_FALLBACK_MODEL,
    maxRetries: process.env.OPENAI_MAX_RETRIES,
    initialRetryDelay: process.env.OPENAI_INITIAL_RETRY_DELAY,
    maxRetryDelay: process.env.OPENAI_MAX_RETRY_DELAY,
    retryMultiplier: process.env.OPENAI_RETRY_MULTIPLIER,
    requestTimeout: process.env.OPENAI_REQUEST_TIMEOUT_MS,
    connectionTimeout: process.env.OPENAI_CONNECTION_TIMEOUT_MS,
    circuitBreakerThreshold: process.env.OPENAI_CIRCUIT_BREAKER_THRESHOLD,
    circuitBreakerWindow: process.env.OPENAI_CIRCUIT_BREAKER_WINDOW_MS,
    circuitBreakerResetTimeout: process.env.OPENAI_CIRCUIT_BREAKER_RESET_TIMEOUT_MS,
    rateLimitEnabled: process.env.AI_RATE_LIMIT_ENABLED,
    rateLimitPerMinute: process.env.AI_RATE_LIMIT_PER_MINUTE,
    rateLimitPerHour: process.env.AI_RATE_LIMIT_PER_HOUR,
    rateLimitPerDay: process.env.AI_RATE_LIMIT_PER_DAY,
    dailyCostLimit: process.env.AI_DAILY_COST_LIMIT,
    monthlyCostLimit: process.env.AI_MONTHLY_COST_LIMIT,
    costAlertThreshold: process.env.AI_COST_ALERT_THRESHOLD,
    cacheEnabled: process.env.AI_CACHE_ENABLED,
    cacheTTL: process.env.AI_CACHE_TTL_SECONDS,
    cacheMaxSize: process.env.AI_CACHE_MAX_SIZE,
    maxInputLength: process.env.AI_MAX_INPUT_LENGTH,
    enablePromptInjectionDetection: process.env.AI_ENABLE_PROMPT_INJECTION_DETECTION,
    enablePIIDetection: process.env.AI_ENABLE_PII_DETECTION,
    logLevel: process.env.AI_LOG_LEVEL,
    enableStructuredLogging: process.env.AI_ENABLE_STRUCTURED_LOGGING,
    enableAuditLogging: process.env.AI_ENABLE_AUDIT_LOGGING,
    enableFallbackModel: process.env.AI_ENABLE_FALLBACK_MODEL,
    enableRequestDeduplication: process.env.AI_ENABLE_REQUEST_DEDUPLICATION,
    enableTokenTracking: process.env.AI_ENABLE_TOKEN_TRACKING,
    environment: (process.env.AI_ENVIRONMENT as 'development' | 'staging' | 'production' | undefined) ||
                 (process.env.NODE_ENV === 'production' ? 'production' : 'development'),
  };

  try {
    cachedConfig = AIConfigSchema.parse(rawConfig);
    return cachedConfig;
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error('AI Configuration validation failed:', error.issues);
      // Return defaults on validation failure
      cachedConfig = AIConfigSchema.parse({});
      return cachedConfig;
    }
    throw error;
  }
}

/**
 * Reset cached configuration (useful for testing or runtime updates)
 */
export function resetAIConfig(): void {
  cachedConfig = null;
}

/**
 * Validate configuration on startup
 */
export function validateAIConfig(): { valid: boolean; errors: string[] } {
  try {
    getAIConfig();
    return { valid: true, errors: [] };
  } catch (error) {
    const errors = error instanceof z.ZodError
      ? error.issues.map((e: z.ZodIssue) => `${e.path.join('.')}: ${e.message}`)
      : [String(error)];
    return { valid: false, errors };
  }
}

