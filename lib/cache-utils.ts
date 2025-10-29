/**
 * Cache utilities for validation calculations
 */

export const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

export interface CacheData<T> {
  data: T;
  timestamp: number;
}

/**
 * Get cached data if it exists and is not expired
 */
export function getCachedData<T>(key: string): T | null {
  try {
    const cachedData = localStorage.getItem(key);
    if (!cachedData) return null;
    
    const parsedCache: CacheData<T> = JSON.parse(cachedData);
    
    // Check if cache is recent
    if (Date.now() - parsedCache.timestamp < CACHE_DURATION) {
      return parsedCache.data;
    }
    
    // Cache expired, remove it
    localStorage.removeItem(key);
    return null;
  } catch (error) {
    console.warn(`Failed to parse cached data for key ${key}:`, error);
    localStorage.removeItem(key);
    return null;
  }
}

/**
 * Set cached data with timestamp
 */
export function setCachedData<T>(key: string, data: T): void {
  try {
    const cacheData: CacheData<T> = {
      data,
      timestamp: Date.now()
    };
    localStorage.setItem(key, JSON.stringify(cacheData));
  } catch (error) {
    console.warn(`Failed to cache data for key ${key}:`, error);
  }
}

/**
 * Generate cache key for quote validations
 */
export function getQuoteValidationsCacheKey(quoteIds: string[]): string {
  return `quote-validations-${quoteIds.sort().join('-')}`;
}

/**
 * Generate cache key for status counts
 */
export function getStatusCountsCacheKey(quoteIds: string[]): string {
  return `quote-status-counts-${quoteIds.sort().join('-')}`;
}

/**
 * Clear all validation-related cache
 */
export function clearValidationCache(): void {
  const keys = Object.keys(localStorage);
  keys.forEach(key => {
    if (key.startsWith('quote-validations-') || key.startsWith('quote-status-counts-')) {
      localStorage.removeItem(key);
    }
  });
}

/**
 * Clear cache for specific quotes
 */
export function clearCacheForQuotes(quoteIds: string[]): void {
  const validationsKey = getQuoteValidationsCacheKey(quoteIds);
  const statusKey = getStatusCountsCacheKey(quoteIds);
  
  localStorage.removeItem(validationsKey);
  localStorage.removeItem(statusKey);
}
