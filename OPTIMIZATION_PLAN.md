# Performance Optimization Plan

## Executive Summary

This plan identifies and addresses performance bottlenecks in the OpenAI quote agent and rule authoring agent implementations. The optimizations focus on reducing database queries, implementing intelligent caching, parallelizing operations, and optimizing OpenAI API calls.

**Expected Improvements:**
- 40-60% reduction in response time (from ~2-3s to ~1-1.5s)
- 50-70% reduction in database queries per request
- 30-50% reduction in OpenAI API costs (via prompt optimization)
- Improved scalability for concurrent requests

---

## Current Performance Bottlenecks

### 1. **Sequential Database Queries** 🔴 High Impact
**Location:** `lib/openai-quote-agent.ts:297-301`

**Problem:**
- `getAllContext()` fetches 3 separate contexts
- `getNextQuoteId()` makes 2 separate queries sequentially
- All operations are sequential, increasing total latency

**Impact:** ~800-1200ms wasted on sequential DB queries

### 2. **No Server-Side Caching** 🔴 High Impact
**Location:** `lib/mcp-server.ts`

**Problem:**
- Product context is static but fetched on every request
- Company/Account Executive context fetched fresh every time
- No cache invalidation strategy
- Quote ID calculation happens on every request

**Impact:** Redundant database queries increase latency and database load

### 3. **Large OpenAI Prompts** 🟡 Medium Impact
**Location:** `lib/openai-quote-agent.ts:309-355`

**Problem:**
- System prompt includes ALL company/account executive/product context
- Context is often irrelevant to the specific request
- Larger prompts = higher costs + slower responses
- No context pruning based on input

**Impact:** 30-50% higher API costs, ~200-400ms slower responses

### 4. **Sequential Post-Processing** 🟡 Medium Impact
**Location:** `lib/openai-quote-agent.ts:414-433`

**Problem:**
- `getPricingRecommendation()` called after OpenAI response
- Could be parallelized or cached
- Pricing recommendation could be fetched before OpenAI call

**Impact:** ~200-300ms sequential wait

### 5. **Inefficient Quote ID Calculation** 🟡 Medium Impact
**Location:** `lib/openai-quote-agent.ts:633-675`

**Problem:**
- Two separate queries for approved and latest quotes
- Could be combined into single query with conditional logic
- No caching of quote ID sequence

**Impact:** ~150-250ms wasted on redundant queries

---

## Optimization Strategy

### Phase 1: Database Query Optimization ⚡ Quick Wins (High ROI)

#### 1.1 Parallelize Context Fetching
**Current:**
```typescript
const mcpContext = await MCPServer.getAllContext();
const companyContext = await MCPServer.getCompanyContext();
const productContext = await MCPServer.getProductContext();
const { nextQuoteId } = await this.getNextQuoteId();
```

**Optimized:**
```typescript
const [mcpContext, companyContext, productContext, quoteIdData] = await Promise.all([
  MCPServer.getAllContext(),
  MCPServer.getCompanyContext(),
  MCPServer.getProductContext(),
  this.getNextQuoteId()
]);
```

**Expected Gain:** ~600-900ms → parallel execution reduces to ~200-300ms

#### 1.2 Optimize Quote ID Query
**Current:** 2 separate queries (approved + latest)
**Optimized:** Single query using UNION or conditional SELECT

**Expected Gain:** ~150-250ms → ~50-100ms

#### 1.3 Combine Related Queries
Merge company context queries where possible using JOINs instead of multiple fetches.

**Expected Gain:** ~100-150ms per request

---

### Phase 2: Intelligent Caching 🎯 High Impact (Medium Effort)

#### 2.1 Server-Side Context Cache
**Implementation:**
- In-memory cache with TTL (Node.js Map-based)
- Cache keys: `mcp:companies`, `mcp:products`, `mcp:account_executives`
- Cache duration: 5 minutes (configurable)
- Invalidation on data mutations

**Cache Strategy:**
```typescript
// lib/mcp-cache.ts (new file)
interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

class MCPServerCache {
  private cache = new Map<string, CacheEntry<any>>();
  
  get<T>(key: string): T | null;
  set<T>(key: string, data: T, ttl: number): void;
  invalidate(pattern: string): void;
}
```

**Expected Gain:** 
- First request: No change
- Subsequent requests: ~800-1200ms → ~10-50ms (95%+ reduction)

#### 2.2 Product Context Cache (Static Data)
**Implementation:**
- Product context is static → cache indefinitely until code deploy
- No database query needed for products
- Invalidate only on application restart or explicit refresh

**Expected Gain:** ~50-100ms saved per request

#### 2.3 Quote ID Sequence Cache
**Implementation:**
- Cache the latest quote ID with short TTL (30 seconds)
- Use optimistic locking or database-level sequence if possible
- Fallback to query only on cache miss

**Expected Gain:** ~100-200ms → ~5-10ms for cached requests

---

### Phase 3: OpenAI Prompt Optimization 💰 Cost & Speed (High ROI)

#### 3.1 Smart Context Pruning
**Current:** Include ALL companies, products, account executives in prompt

**Optimized:**
- Extract company name from input before OpenAI call
- Only include relevant context (matching companies, related products)
- Use shorter, focused prompts

**Implementation:**
```typescript
// Extract entities before OpenAI call
const extractedEntities = await this.extractBasicEntities(input);
const relevantCompanyContext = await MCPServer.getCompanyContext(extractedEntities.companyName);
const relevantProductContext = this.filterProductsByMention(extractedEntities.products, productContext);
```

**Expected Gain:**
- Prompt size: 70-80% reduction
- API costs: 30-50% reduction
- Response time: 200-400ms faster

#### 3.2 Context Summarization
**Optimization:**
- Instead of full company/product lists, provide summary statistics
- Only include top 5-10 most relevant items
- Use aggregation instead of listing all items

**Expected Gain:** Further 20-30% prompt size reduction

#### 3.3 Prompt Template Optimization
- Remove redundant instructions
- Use more concise language
- Structure for better model parsing

**Expected Gain:** 10-15% prompt size reduction

---

### Phase 4: Parallel Processing 🚀 Medium Impact

#### 4.1 Parallel Post-Processing
**Current:**
```typescript
const completion = await openai.chat.completions.create(...);
const parsedData = JSON.parse(...);
// ... validation
const pricingRec = await MCPServer.getPricingRecommendation(...); // Sequential
```

**Optimized:**
```typescript
const completion = await openai.chat.completions.create(...);
const [parsedData, pricingRec] = await Promise.all([
  this.parseAndValidate(completion),
  this.getPricingRecommendationPreview(companyId, productFamily) // Start early
]);
```

**Expected Gain:** ~200-300ms → ~100-150ms (parallel execution)

#### 4.2 Early Context Extraction
Extract basic entities (company name, products) before full OpenAI call to:
- Pre-fetch relevant context
- Start pricing recommendations early
- Parallelize independent operations

**Expected Gain:** ~100-200ms saved

---

### Phase 5: Advanced Optimizations 🎨 Long-term

#### 5.1 Streaming Responses (UX Improvement)
**Implementation:**
- Use OpenAI streaming for better perceived performance
- Show progress to users during processing

**Benefit:** Improved UX, not necessarily faster total time

#### 5.2 Request Deduplication
**Implementation:**
- Cache OpenAI responses for identical inputs
- Short TTL (1-5 minutes) for quote requests
- Prevent duplicate processing

**Benefit:** Instant responses for duplicate requests

#### 5.3 Database Query Optimization
- Add database indexes on frequently queried fields
- Optimize Supabase queries with proper indexes
- Use database views for common aggregations

**Benefit:** 20-30% faster database queries

---

## Implementation Plan

### Week 1: Quick Wins (Phase 1)
**Priority:** 🔴 High  
**Effort:** 4-6 hours  
**Impact:** 40-50% performance improvement

1. ✅ Parallelize context fetching
2. ✅ Optimize quote ID query
3. ✅ Combine related database queries

**Deliverables:**
- Optimized `openai-quote-agent.ts`
- Optimized `mcp-server.ts` queries

### Week 2: Caching Infrastructure (Phase 2)
**Priority:** 🔴 High  
**Effort:** 8-12 hours  
**Impact:** 50-70% reduction in database queries

1. ✅ Implement server-side cache utility
2. ✅ Add caching to MCP Server methods
3. ✅ Implement cache invalidation
4. ✅ Cache product context (static data)
5. ✅ Cache quote ID calculations

**Deliverables:**
- `lib/mcp-cache.ts` (new file)
- Updated `mcp-server.ts` with caching
- Updated `openai-quote-agent.ts` with quote ID cache

### Week 3: Prompt Optimization (Phase 3)
**Priority:** 🟡 Medium  
**Effort:** 6-8 hours  
**Impact:** 30-50% cost reduction, 200-400ms faster

1. ✅ Implement entity extraction utility
2. ✅ Add context pruning logic
3. ✅ Optimize prompt templates
4. ✅ Add context summarization

**Deliverables:**
- `lib/context-pruner.ts` (new file)
- Updated agent prompts
- Entity extraction utility

### Week 4: Parallel Processing (Phase 4)
**Priority:** 🟡 Medium  
**Effort:** 4-6 hours  
**Impact:** 100-200ms additional improvement

1. ✅ Parallelize post-processing
2. ✅ Early context extraction
3. ✅ Optimize validation flow

**Deliverables:**
- Refactored post-processing logic
- Parallel validation and pricing checks

### Week 5: Advanced Features (Phase 5 - Optional)
**Priority:** 🟢 Low  
**Effort:** Variable  
**Impact:** UX improvements, additional optimizations

1. ⚪ Streaming responses (optional)
2. ⚪ Request deduplication (optional)
3. ⚪ Database indexing audit (optional)

---

## Metrics & Monitoring

### Key Performance Indicators

1. **Response Time**
   - Current: ~2-3 seconds
   - Target: ~1-1.5 seconds
   - Measurement: End-to-end request time

2. **Database Queries per Request**
   - Current: 5-7 queries
   - Target: 2-3 queries (with cache hits)
   - Measurement: Query count logging

3. **OpenAI API Costs**
   - Current: Full context prompts
   - Target: 30-50% reduction
   - Measurement: Token usage tracking

4. **Cache Hit Rate**
   - Target: >80% for context data
   - Measurement: Cache statistics

### Monitoring Implementation

```typescript
// Add performance logging
const startTime = Date.now();
// ... operation ...
const duration = Date.now() - startTime;
console.log(`[PERF] ${operationName}: ${duration}ms`);
```

---

## Risk Assessment

### Low Risk ✅
- Parallelizing operations (isolated changes)
- Adding caching layer (additive, non-breaking)
- Prompt optimization (behavioral testing needed)

### Medium Risk ⚠️
- Quote ID calculation changes (race conditions possible)
- Cache invalidation timing (stale data risk)

### Mitigation Strategies
1. Comprehensive testing after each phase
2. Feature flags for gradual rollout
3. Cache monitoring and alerts
4. Fallback to original behavior on errors

---

## Success Criteria

### Must Have
- ✅ 40%+ reduction in average response time
- ✅ 50%+ reduction in database queries
- ✅ No regression in accuracy or functionality
- ✅ All existing tests pass

### Nice to Have
- ✅ 30%+ reduction in OpenAI API costs
- ✅ >80% cache hit rate
- ✅ Improved error handling and logging

---

## Testing Strategy

### Unit Tests
- Cache hit/miss scenarios
- Parallel execution correctness
- Prompt optimization validation

### Integration Tests
- End-to-end quote processing
- Rule authoring workflow
- Cache invalidation flow

### Performance Tests
- Load testing with concurrent requests
- Cache effectiveness measurement
- Response time benchmarks

---

## Rollout Plan

1. **Development:** Implement changes in feature branch
2. **Testing:** Run full test suite + performance benchmarks
3. **Staging:** Deploy to staging environment
4. **Monitoring:** Monitor metrics for 24-48 hours
5. **Production:** Gradual rollout (10% → 50% → 100%)
6. **Validation:** Compare metrics before/after

---

## Files to Modify

### New Files
- `lib/mcp-cache.ts` - Server-side caching utility
- `lib/context-pruner.ts` - Smart context pruning logic
- `lib/entity-extractor.ts` - Basic entity extraction (company, products)

### Modified Files
- `lib/openai-quote-agent.ts` - Main optimization target
- `lib/mcp-server.ts` - Add caching, optimize queries
- `lib/rule-authoring-agent.ts` - Apply similar optimizations

### Configuration
- `.env` - Add cache TTL configuration
- `lib/config.ts` (if exists) - Cache configuration

---

## Next Steps

1. **Review this plan** - Get approval on approach
2. **Prioritize phases** - Confirm which phases to implement
3. **Start with Phase 1** - Quick wins for immediate impact
4. **Measure baseline** - Establish current performance metrics
5. **Iterate** - Implement → Test → Measure → Optimize

---

## Questions for Consideration

1. **Cache Storage:** In-memory (Node.js Map) vs Redis vs Supabase Edge Functions cache?
   - **Recommendation:** Start with in-memory, migrate to Redis if scaling

2. **Cache Invalidation:** Event-driven vs TTL-based?
   - **Recommendation:** TTL-based for now, add event-driven for critical updates

3. **Prompt Optimization Aggressiveness:** How much context reduction is acceptable?
   - **Recommendation:** Start conservative (50% reduction), measure accuracy, iterate

4. **Streaming:** Is streaming responses a priority for UX?
   - **Recommendation:** Nice-to-have, implement after core optimizations

