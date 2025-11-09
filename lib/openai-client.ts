import OpenAI from "openai";
import { getAIConfig } from './ai-config';
import { aiLogger } from './ai-logger';
import { aiCache } from './ai-cache';
import { aiMetrics } from './ai-metrics';
import { aiAudit } from './ai-audit';

let cachedClient: OpenAI | null = null;

interface CircuitBreakerState {
  failures: number;
  lastFailureTime: number;
  state: 'closed' | 'open' | 'half-open';
}

class EnhancedOpenAIClient {
  private config = getAIConfig();
  private circuitBreaker: CircuitBreakerState = {
    failures: 0,
    lastFailureTime: 0,
    state: 'closed',
  };
  private pendingRequests = new Map<string, Promise<any>>();

  /**
   * Get or create OpenAI client
   */
  private getClient(): OpenAI {
    if (cachedClient) {
      return cachedClient;
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY environment variable is not set");
    }

    cachedClient = new OpenAI({ 
      apiKey,
      timeout: this.config.requestTimeout,
    });
    return cachedClient;
  }

  /**
   * Check circuit breaker state
   */
  private checkCircuitBreaker(): boolean {
    const now = Date.now();
    
    if (this.circuitBreaker.state === 'open') {
      // Check if we should try to reset
      if (now - this.circuitBreaker.lastFailureTime > this.config.circuitBreakerResetTimeout) {
        this.circuitBreaker.state = 'half-open';
        aiLogger.info('Circuit breaker moving to half-open state', {
          correlationId: aiLogger.getCorrelationId(),
        });
        return true;
      }
      return false;
    }

    return true;
  }

  /**
   * Record circuit breaker success
   */
  private recordSuccess(): void {
    if (this.circuitBreaker.state === 'half-open') {
      this.circuitBreaker.state = 'closed';
      this.circuitBreaker.failures = 0;
      aiLogger.info('Circuit breaker closed after successful request', {
        correlationId: aiLogger.getCorrelationId(),
      });
    } else if (this.circuitBreaker.state === 'closed') {
      // Reset failure count on success
      this.circuitBreaker.failures = Math.max(0, this.circuitBreaker.failures - 1);
    }
  }

  /**
   * Record circuit breaker failure
   */
  private recordFailure(): void {
    this.circuitBreaker.failures++;
    this.circuitBreaker.lastFailureTime = Date.now();

    if (this.circuitBreaker.failures >= this.config.circuitBreakerThreshold) {
      this.circuitBreaker.state = 'open';
      aiLogger.error('Circuit breaker opened due to repeated failures', undefined, {
        correlationId: aiLogger.getCorrelationId(),
        failures: this.circuitBreaker.failures,
        threshold: this.config.circuitBreakerThreshold,
      });
    }
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Retry with exponential backoff
   */
  private async retryWithBackoff<T>(
    fn: () => Promise<T>,
    retries: number = this.config.maxRetries,
    delay: number = this.config.initialRetryDelay
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const result = await fn();
        if (attempt > 0) {
          aiLogger.info(`Request succeeded after ${attempt} retries`, {
            correlationId: aiLogger.getCorrelationId(),
            retries: attempt,
          });
        }
        return result;
      } catch (error) {
        lastError = error as Error;
        const isRetryable = this.isRetryableError(error as Error);

        if (attempt < retries && isRetryable) {
          const backoffDelay = Math.min(
            delay * Math.pow(this.config.retryMultiplier, attempt),
            this.config.maxRetryDelay
          );

          aiLogger.warn(`Request failed, retrying in ${backoffDelay}ms`, {
            correlationId: aiLogger.getCorrelationId(),
            attempt: attempt + 1,
            maxRetries: retries,
            error: lastError.message,
          });

          await this.sleep(backoffDelay);
        } else {
          break;
        }
      }
    }

    throw lastError || new Error('Request failed after retries');
  }

  /**
   * Check if error is retryable
   */
  private isRetryableError(error: Error): boolean {
    const retryablePatterns = [
      /timeout/i,
      /network/i,
      /ECONNRESET/i,
      /ETIMEDOUT/i,
      /rate limit/i,
      /429/i,
      /500/i,
      /502/i,
      /503/i,
      /504/i,
    ];

    const errorMessage = error.message || String(error);
    return retryablePatterns.some(pattern => pattern.test(errorMessage));
  }

  /**
   * Generate cache key for request
   */
  private generateCacheKey(
    messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    model: string,
    options?: OpenAI.Chat.Completions.ChatCompletionCreateParams
  ): string {
    const key = JSON.stringify({
      messages,
      model,
      temperature: options?.temperature || 0,
      max_tokens: options?.max_tokens,
    });
    return key;
  }

  /**
   * Create chat completion with all enterprise features
   */
  async createChatCompletion(
    params: OpenAI.Chat.Completions.ChatCompletionCreateParams,
    options: {
      useCache?: boolean;
      useDeduplication?: boolean;
      userId?: string;
      organizationId?: string;
    } = {}
  ): Promise<OpenAI.Chat.Completions.ChatCompletion> {
    const startTime = Date.now();
    const correlationId = aiLogger.getCorrelationId();
    const model = params.model || this.config.model;
    const useCache = options.useCache !== false && this.config.cacheEnabled;
    const useDeduplication = options.useDeduplication !== false && this.config.enableRequestDeduplication;

    // Check circuit breaker
    if (!this.checkCircuitBreaker()) {
      throw new Error('Circuit breaker is open - too many failures');
    }

    // Check cache
    if (useCache) {
      const cacheKey = this.generateCacheKey(params.messages, model, params);
      const cached = aiCache.get<OpenAI.Chat.Completions.ChatCompletion>(
        cacheKey,
        model,
        params.temperature ?? undefined
      );
      
      if (cached) {
        aiLogger.info('Cache hit for OpenAI request', {
          correlationId,
          model,
        });
        return cached;
      }
    }

    // Check for duplicate requests
    if (useDeduplication) {
      const cacheKey = this.generateCacheKey(params.messages, model, params);
      const pending = this.pendingRequests.get(cacheKey);
      if (pending) {
        aiLogger.info('Deduplicating duplicate request', {
          correlationId,
          model,
        });
        return pending;
      }
    }

    // Execute request with retry
    // Ensure streaming is disabled for this method
    const requestParams = { ...params, stream: false as const };
    const requestPromise = this.retryWithBackoff(async () => {
      const client = this.getClient();
      const completion = await client.chat.completions.create(requestParams);
      return completion;
    }) as Promise<OpenAI.Chat.Completions.ChatCompletion>;

    // Track pending request for deduplication
    if (useDeduplication) {
      const cacheKey = this.generateCacheKey(params.messages, model, params);
      this.pendingRequests.set(cacheKey, requestPromise);
      requestPromise.finally(() => {
        this.pendingRequests.delete(cacheKey);
      });
    }

    try {
      const completion = await requestPromise;
      const latency = Date.now() - startTime;

      // Record success
      this.recordSuccess();

      // Type guard: ensure this is a ChatCompletion, not a Stream
      if ('usage' in completion === false) {
        throw new Error('Streaming completions are not supported by this method');
      }

      // Extract token usage
      const usage = completion.usage || {
        prompt_tokens: 0,
        completion_tokens: 0,
        total_tokens: 0,
      };

      const estimatedCost = aiLogger.calculateTokenCost(
        usage.prompt_tokens || 0,
        usage.completion_tokens || 0,
        model
      );

      // Cache result
      if (useCache) {
        const cacheKey = this.generateCacheKey(params.messages, model, params);
        aiCache.set(cacheKey, model, completion, params.temperature ?? undefined);
      }

      // Record metrics
      if (this.config.enableTokenTracking) {
        await aiMetrics.recordUsage({
          userId: options.userId,
          organizationId: options.organizationId,
          operationType: 'chat_completion',
          model,
          inputTokens: usage.prompt_tokens || 0,
          outputTokens: usage.completion_tokens || 0,
          totalTokens: usage.total_tokens || 0,
          estimatedCost,
          timestamp: new Date(),
        });
      }

      // Audit log
      if (this.config.enableAuditLogging) {
        const inputText = JSON.stringify(params.messages);
        const outputText = completion.choices[0]?.message?.content || '';
        
        const auditEntry = aiAudit.createAuditEntry(
          'other',
          inputText,
          outputText,
          model,
          {
            inputTokens: usage.prompt_tokens || 0,
            outputTokens: usage.completion_tokens || 0,
            totalTokens: usage.total_tokens || 0,
            estimatedCost,
          },
          true,
          {
            userId: options.userId,
            organizationId: options.organizationId,
          }
        );
        await aiAudit.logOperation(auditEntry);
      }

      // Log success
      aiLogger.info('OpenAI request completed', {
        correlationId,
        model,
        latency,
        totalTokens: usage.total_tokens || 0,
        estimatedCost,
      }, {
        inputTokens: usage.prompt_tokens || 0,
        outputTokens: usage.completion_tokens || 0,
        totalTokens: usage.total_tokens || 0,
        estimatedCost,
      }, {
        latency,
        success: true,
      });

      return completion;
    } catch (error) {
      const latency = Date.now() - startTime;
      
      // Record failure
      this.recordFailure();

      // Audit log failure
      if (this.config.enableAuditLogging) {
        const inputText = JSON.stringify(params.messages);
        const auditEntry = aiAudit.createAuditEntry(
          'other',
          inputText,
          null,
          model,
          {
            inputTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
            estimatedCost: 0,
          },
          false,
          {
            userId: options.userId,
            organizationId: options.organizationId,
            errorMessage: error instanceof Error ? error.message : String(error),
          }
        );
        await aiAudit.logOperation(auditEntry);
      }

      // Log error
      aiLogger.error('OpenAI request failed', error as Error, {
        correlationId,
        model,
        latency,
      });

      throw error;
    }
  }
}

// Singleton instance
const enhancedClient = new EnhancedOpenAIClient();

/**
 * Get OpenAI client (backward compatible)
 */
export function getOpenAIClient(): OpenAI {
  if (cachedClient) {
    return cachedClient;
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY environment variable is not set");
  }

  cachedClient = new OpenAI({ apiKey });
  return cachedClient;
}

/**
 * Get enhanced OpenAI client with enterprise features
 */
export function getEnhancedOpenAIClient(): EnhancedOpenAIClient {
  return enhancedClient;
}
