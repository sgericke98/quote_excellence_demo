import { getAIConfig } from './ai-config';
import { randomUUID } from 'crypto';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  correlationId?: string;
  userId?: string;
  operationType?: string;
  [key: string]: unknown;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCost: number;
}

export interface PerformanceMetrics {
  latency: number;
  success: boolean;
  errorType?: string;
  retryCount?: number;
}

export interface StructuredLog {
  timestamp: string;
  level: LogLevel;
  message: string;
  correlationId: string;
  context?: LogContext;
  tokenUsage?: TokenUsage;
  performance?: PerformanceMetrics;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
}

class AILogger {
  private config = getAIConfig();
  private correlationId: string | null = null;

  /**
   * Set correlation ID for request tracking
   */
  setCorrelationId(id: string): void {
    this.correlationId = id;
  }

  /**
   * Generate new correlation ID
   */
  generateCorrelationId(): string {
    const id = randomUUID();
    this.correlationId = id;
    return id;
  }

  /**
   * Get current correlation ID
   */
  getCorrelationId(): string {
    if (!this.correlationId) {
      return this.generateCorrelationId();
    }
    return this.correlationId;
  }

  /**
   * Check if log level should be logged
   */
  private shouldLog(level: LogLevel): boolean {
    const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
    const configLevel = this.config.logLevel;
    const configIndex = levels.indexOf(configLevel);
    const logIndex = levels.indexOf(level);
    return logIndex >= configIndex;
  }

  /**
   * Format log entry
   */
  private formatLog(
    level: LogLevel,
    message: string,
    context?: LogContext,
    tokenUsage?: TokenUsage,
    performance?: PerformanceMetrics,
    error?: Error
  ): StructuredLog {
    return {
      timestamp: new Date().toISOString(),
      level,
      message,
      correlationId: context?.correlationId || this.getCorrelationId(),
      context: context ? { ...context, correlationId: undefined } : undefined,
      tokenUsage,
      performance,
      error: error ? {
        name: error.name,
        message: error.message,
        stack: error.stack,
      } : undefined,
    };
  }

  /**
   * Write log entry
   */
  private writeLog(log: StructuredLog): void {
    if (!this.shouldLog(log.level)) {
      return;
    }

    if (this.config.enableStructuredLogging) {
      // Structured JSON logging
      console.log(JSON.stringify(log));
    } else {
      // Simple console logging
      const prefix = `[${log.timestamp}] [${log.level.toUpperCase()}] [${log.correlationId}]`;
      console[log.level === 'error' ? 'error' : log.level === 'warn' ? 'warn' : 'log'](
        `${prefix} ${log.message}`,
        log.context ? `Context: ${JSON.stringify(log.context)}` : '',
        log.tokenUsage ? `Tokens: ${log.tokenUsage.totalTokens} (Cost: $${log.tokenUsage.estimatedCost.toFixed(4)})` : '',
        log.performance ? `Latency: ${log.performance.latency}ms` : '',
        log.error ? `Error: ${log.error.message}` : ''
      );
    }
  }

  /**
   * Log debug message
   */
  debug(message: string, context?: LogContext): void {
    this.writeLog(this.formatLog('debug', message, context));
  }

  /**
   * Log info message
   */
  info(message: string, context?: LogContext, tokenUsage?: TokenUsage, performance?: PerformanceMetrics): void {
    this.writeLog(this.formatLog('info', message, context, tokenUsage, performance));
  }

  /**
   * Log warning message
   */
  warn(message: string, context?: LogContext, error?: Error): void {
    this.writeLog(this.formatLog('warn', message, context, undefined, undefined, error));
  }

  /**
   * Log error message
   */
  error(message: string, error?: Error, context?: LogContext): void {
    this.writeLog(this.formatLog('error', message, context, undefined, undefined, error));
  }

  /**
   * Log AI operation with full context
   */
  logOperation(
    operationType: string,
    message: string,
    options: {
      context?: LogContext;
      tokenUsage?: TokenUsage;
      performance?: PerformanceMetrics;
      error?: Error;
    } = {}
  ): void {
    const { context = {}, tokenUsage, performance, error } = options;
    const level = error ? 'error' : 'info';
    
    this.writeLog(
      this.formatLog(
        level,
        message,
        { ...context, operationType },
        tokenUsage,
        performance,
        error
      )
    );
  }

  /**
   * Calculate token cost (approximate)
   */
  calculateTokenCost(inputTokens: number, outputTokens: number, model: string = 'gpt-5'): number {
    // Pricing per 1M tokens (as of 2024)
    const pricing: Record<string, { input: number; output: number }> = {
      'gpt-5': { input: 1.25, output: 10.00 },
      'gpt-5-mini': { input: 0.25, output: 2.00 },
      'gpt-5-nano': { input: 0.05, output: 0.4 },
      'gpt-4o': { input: 2.50, output: 10.00 },
      'gpt-4o-mini': { input: 0.15, output: 0.60 },
      'gpt-4': { input: 30.00, output: 60.00 },
      'gpt-3.5-turbo': { input: 0.50, output: 1.50 },
    };

    const modelPricing = pricing[model] || pricing['gpt-5'];
    const inputCost = (inputTokens / 1_000_000) * modelPricing.input;
    const outputCost = (outputTokens / 1_000_000) * modelPricing.output;
    
    return inputCost + outputCost;
  }
}

// Singleton instance
export const aiLogger = new AILogger();

