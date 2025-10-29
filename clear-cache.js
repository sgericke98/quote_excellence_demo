// Clear validation cache script
// Run this in the browser console

// Clear all validation-related cache
const keys = Object.keys(localStorage);
let clearedCount = 0;

keys.forEach(key => {
  if (key.startsWith('quote-validations-') || key.startsWith('quote-status-counts-')) {
    localStorage.removeItem(key);
    clearedCount++;
    console.log(`🗑️ Cleared cache key: ${key}`);
  }
});

console.log(`✅ Validation cache cleared successfully! Removed ${clearedCount} cache entries.`);
console.log('🔄 Refresh the page to see fresh validation calculations.');
