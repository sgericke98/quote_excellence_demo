import { getAIConfig } from './ai-config';
import { aiLogger } from './ai-logger';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  limit: number;
}

export interface RateLimitKey {
  userId?: string;
  ipAddress?: string;
  organizationId?: string;
  apiKey?: string;
}

class AIRateLimiter {
  private config = getAIConfig();
  
  // In-memory rate limit store (in production, use Redis or database)
  private rateLimitStore = new Map<string, {
    count: number;
    resetAt: number;
    window: 'minute' | 'hour' | 'day';
  }>();

  /**
   * Generate rate limit key
   */
  private generateKey(identifier: RateLimitKey, window: 'minute' | 'hour' | 'day'): string {
    const parts: string[] = [];
    
    if (identifier.userId) parts.push(`user:${identifier.userId}`);
    if (identifier.organizationId) parts.push(`org:${identifier.organizationId}`);
    if (identifier.ipAddress) parts.push(`ip:${identifier.ipAddress}`);
    if (identifier.apiKey) parts.push(`key:${identifier.apiKey.substring(0, 8)}`);
    
    const baseKey = parts.join('|') || 'global';
    const now = new Date();
    let timeKey = '';

    if (window === 'minute') {
      timeKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
    } else if (window === 'hour') {
      timeKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}`;
    } else {
      timeKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
    }

    return `${baseKey}:${window}:${timeKey}`;
  }

  /**
   * Get rate limit for a window
   */
  private getLimit(window: 'minute' | 'hour' | 'day'): number {
    switch (window) {
      case 'minute':
        return this.config.rateLimitPerMinute;
      case 'hour':
        return this.config.rateLimitPerHour;
      case 'day':
        return this.config.rateLimitPerDay;
      default:
        return 1000;
    }
  }

  /**
   * Calculate reset time
   */
  private getResetTime(window: 'minute' | 'hour' | 'day'): number {
    const now = Date.now();
    const msPerMinute = 60 * 1000;
    const msPerHour = 60 * msPerMinute;
    const msPerDay = 24 * msPerHour;

    switch (window) {
      case 'minute':
        return now + msPerMinute;
      case 'hour':
        return now + msPerHour;
      case 'day':
        return now + msPerDay;
      default:
        return now + msPerHour;
    }
  }

  /**
   * Clean up expired entries
   */
  private cleanup(): void {
    const now = Date.now();
    for (const [key, value] of this.rateLimitStore.entries()) {
      if (value.resetAt < now) {
        this.rateLimitStore.delete(key);
      }
    }
  }

  /**
   * Check rate limit for a request
   */
  checkRateLimit(identifier: RateLimitKey): RateLimitResult {
    if (!this.config.rateLimitEnabled) {
      return {
        allowed: true,
        remaining: Infinity,
        resetAt: Date.now() + 60000,
        limit: Infinity,
      };
    }

    // Cleanup expired entries periodically
    if (Math.random() < 0.01) { // 1% chance to cleanup
      this.cleanup();
    }

    const windows: Array<'minute' | 'hour' | 'day'> = ['minute', 'hour', 'day'];
    let mostRestrictive: RateLimitResult | null = null;

    for (const window of windows) {
      const key = this.generateKey(identifier, window);
      const limit = this.getLimit(window);
      const now = Date.now();

      let entry = this.rateLimitStore.get(key);
      
      // Reset if expired
      if (!entry || entry.resetAt < now) {
        entry = {
          count: 0,
          resetAt: this.getResetTime(window),
          window,
        };
        this.rateLimitStore.set(key, entry);
      }

      entry.count += 1;
      const remaining = Math.max(0, limit - entry.count);
      const allowed = entry.count <= limit;

      const result: RateLimitResult = {
        allowed,
        remaining,
        resetAt: entry.resetAt,
        limit,
      };

      // Track the most restrictive limit
      if (!mostRestrictive || (!result.allowed && mostRestrictive.allowed) || 
          (result.remaining < mostRestrictive.remaining)) {
        mostRestrictive = result;
      }

      // Log rate limit hit
      if (!allowed) {
        aiLogger.warn(`Rate limit exceeded for ${window} window`, {
          correlationId: aiLogger.getCorrelationId(),
          identifier,
          window,
          limit,
          count: entry.count,
        });
      }
    }

    return mostRestrictive!;
  }

  /**
   * Get current rate limit status
   */
  getRateLimitStatus(identifier: RateLimitKey): {
    minute: RateLimitResult;
    hour: RateLimitResult;
    day: RateLimitResult;
  } {
    const windows: Array<'minute' | 'hour' | 'day'> = ['minute', 'hour', 'day'];
    const status: Record<string, RateLimitResult> = {};

    for (const window of windows) {
      const key = this.generateKey(identifier, window);
      const limit = this.getLimit(window);
      const entry = this.rateLimitStore.get(key);
      
      if (entry && entry.resetAt > Date.now()) {
        status[window] = {
          allowed: entry.count <= limit,
          remaining: Math.max(0, limit - entry.count),
          resetAt: entry.resetAt,
          limit,
        };
      } else {
        status[window] = {
          allowed: true,
          remaining: limit,
          resetAt: this.getResetTime(window),
          limit,
        };
      }
    }

    return {
      minute: status.minute,
      hour: status.hour,
      day: status.day,
    };
  }

  /**
   * Reset rate limit for identifier (admin function)
   */
  resetRateLimit(identifier: RateLimitKey): void {
    const windows: Array<'minute' | 'hour' | 'day'> = ['minute', 'hour', 'day'];
    
    for (const window of windows) {
      const key = this.generateKey(identifier, window);
      this.rateLimitStore.delete(key);
    }

    aiLogger.info('Rate limit reset', {
      correlationId: aiLogger.getCorrelationId(),
      identifier,
    });
  }
}

// Singleton instance
export const aiRateLimiter = new AIRateLimiter();

