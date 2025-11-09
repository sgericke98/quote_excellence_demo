import { getAIConfig } from './ai-config';
import { createHash } from 'crypto';
import { aiLogger } from './ai-logger';

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
  key: string;
}

export interface CacheOptions {
  ttl?: number;
  keyPrefix?: string;
}

class AICache {
  private config = getAIConfig();
  
  // In-memory cache (in production, use Redis)
  private cache = new Map<string, CacheEntry<unknown>>();
  private maxSize: number;

  constructor() {
    this.maxSize = this.config.cacheMaxSize;
  }

  /**
   * Generate cache key from input
   */
  private generateKey(input: string, model: string, temperature?: number, options?: CacheOptions): string {
    const prefix = options?.keyPrefix || 'ai';
    const hashInput = `${input}:${model}:${temperature || 0}`;
    const hash = createHash('sha256').update(hashInput).digest('hex');
    return `${prefix}:${hash}`;
  }

  /**
   * Clean up expired entries
   */
  private cleanup(): void {
    const now = Date.now();
    const expiredKeys: string[] = [];

    for (const [key, entry] of this.cache.entries()) {
      if (entry.timestamp + entry.ttl < now) {
        expiredKeys.push(key);
      }
    }

    for (const key of expiredKeys) {
      this.cache.delete(key);
    }

    // If still over limit, remove oldest entries
    if (this.cache.size > this.maxSize) {
      const entries = Array.from(this.cache.entries())
        .sort((a, b) => a[1].timestamp - b[1].timestamp);
      
      const toRemove = this.cache.size - this.maxSize;
      for (let i = 0; i < toRemove; i++) {
        this.cache.delete(entries[i][0]);
      }
    }
  }

  /**
   * Get cached value
   */
  get<T>(input: string, model: string, temperature?: number, options?: CacheOptions): T | null {
    if (!this.config.cacheEnabled) {
      return null;
    }

    const key = this.generateKey(input, model, temperature, options);
    const entry = this.cache.get(key);

    if (!entry) {
      return null;
    }

    const now = Date.now();
    if (entry.timestamp + entry.ttl < now) {
      // Expired
      this.cache.delete(key);
      return null;
    }

    aiLogger.debug('Cache hit', {
      correlationId: aiLogger.getCorrelationId(),
      cacheKey: key,
    });

    return entry.data as T;
  }

  /**
   * Set cached value
   */
  set<T>(input: string, model: string, data: T, temperature?: number, options?: CacheOptions): void {
    if (!this.config.cacheEnabled) {
      return;
    }

    // Cleanup before adding
    if (this.cache.size >= this.maxSize) {
      this.cleanup();
    }

    const key = this.generateKey(input, model, temperature, options);
    const ttl = (options?.ttl || this.config.cacheTTL) * 1000; // Convert to milliseconds

    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl,
      key,
    });

    aiLogger.debug('Cache set', {
      correlationId: aiLogger.getCorrelationId(),
      cacheKey: key,
      ttl,
    });
  }

  /**
   * Delete cached value
   */
  delete(input: string, model: string, temperature?: number, options?: CacheOptions): void {
    const key = this.generateKey(input, model, temperature, options);
    this.cache.delete(key);
  }

  /**
   * Clear all cache
   */
  clear(): void {
    this.cache.clear();
    aiLogger.info('Cache cleared', {
      correlationId: aiLogger.getCorrelationId(),
    });
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    size: number;
    maxSize: number;
    hitRate: number;
  } {
    return {
      size: this.cache.size,
      maxSize: this.maxSize,
      hitRate: 0, // Would need to track hits/misses for accurate rate
    };
  }

  /**
   * Invalidate cache by pattern
   */
  invalidatePattern(pattern: string): number {
    let count = 0;
    for (const key of this.cache.keys()) {
      if (key.includes(pattern)) {
        this.cache.delete(key);
        count++;
      }
    }
    return count;
  }
}

// Singleton instance
export const aiCache = new AICache();

