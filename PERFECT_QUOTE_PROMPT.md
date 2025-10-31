# Perfect Quote Prompt for Quote Generation Agent

This prompt is designed to generate a quote that will pass **ALL** validation checks with the highest possible status ("auto-accept").

## The Perfect Quote Prompt

```
Need a quote for Acme Corporation. New Business deal - looking at Enterprise DLP for about 15,000 protected mailboxes. 

We're giving them 15% discount. They want a 2 year term starting Feb 1st, expecting to close by mid-March. Annual upfront billing. 

US East data residency, standard MSA v2.1 terms. Direct channel, they're eligible for promos. Not really competing with anyone else on this one.
```

**Alternative natural formats:**

```
Hey, can you generate a quote for Acme Corp? It's a Financial Services company, Enterprise segment, North America. New Business opportunity.

They need Enterprise DLP (SKU0026) for 15,000 seats. Pricing works out to $120K list, 15% off = $102K net in USD. Two year contract starting February 1st, close date is March 15th. I'd say 75% probability on this one. Annual upfront billing, US East region, standard terms.
```

```
Quick quote needed:
- Company: Acme Corporation (Financial Services, Enterprise, NA)
- Product: Enterprise DLP - 15K protected mailboxes
- Pricing: $120K list, 15% discount = $102K net (USD)
- Terms: 24 months, starts Feb 1, closes March 15
- Confidence: 75%
- Billing: Annual upfront
- Data: US East
```

## Validation Rules Satisfied

### ✅ Customer & Contract Basics (Category 1)
1. **Legal entity validation**: `company_id` must be present → ✅ (Ensure company exists in database)
2. **Regional alignment**: `region` or `companies.region` → ✅ "North America"
3. **Industry classification**: `industry` or `companies.industry` → ✅ "Financial Services"
4. **Opportunity type validation**: `opportunity_type` → ✅ "New Business"

### ✅ Product/SKU Integrity (Category 2)
5. **SKU existence**: `primary_sku` must be present → ✅ "SKU0026"
6. **Product family validation**: `product_family` must be present → ✅ "Enterprise DLP"
7. **Unit of measure validation**: `unit_of_measure` → ✅ "Seats" or "Protected Mailboxes"
8. **Bundle rules**: Both `product_family` and `primary_sku` → ✅ Both present

### ✅ Licensing Metrics & Quantities (Category 3)
9. **Quantity validation**: `quantity` >= 1 → ✅ 15,000
10. **Minimum threshold**: `quantity` >= 1,000 → ✅ 15,000 (PASSED)
11. **Volume tier validation**: `quantity` >= 10,000 → ✅ 15,000 (Enterprise tier - PASSED)

### ✅ Pricing & Discounting (Category 4)
12. **Total value validation**: `total_value` > 0 → ✅ $102,000
13. **Discount authorization**: 
    - <= 20% → ✅ 15% (PASSED - within standard limits)
14. **Price book alignment**: `product_family` present → ✅ "Enterprise DLP"
15. **Currency validation**: `currency` present → ✅ "USD"
16. **Price consistency**: Both `list_price` and `net_price` > 0 → ✅ $120,000 and $102,000

### ✅ Compliance & Security (Category 5)
17. **Data residency**: `data_residency` present → ✅ "US East"
18. **Industry compliance**: `industry` or `companies.industry` → ✅ "Financial Services"
19. **Security clearance**: `status` != 'flag-review' → ✅ (Will be "auto-accept")
20. **Regional compliance**: `region` or `companies.region` → ✅ "North America"

### ✅ Terms & Conditions (Category 6)
21. **Term length validation**: `term_length` present → ✅ "24 months"
22. **Close date validation**: `close_date` present → ✅ "2025-03-15"
23. **Probability assessment**: `probability` >= 50% → ✅ 75% (High probability - PASSED)
24. **Contract terms**: `master_terms` present → ✅ "Standard MSA v2.1"

## Key Requirements for Perfect Quote

### Must-Have Fields (Will FAIL if missing):
- `company_id` - Must exist in database
- `primary_sku` - Must be specified
- `product_family` - Must be specified
- `quantity` - Must be >= 1
- `total_value` - Must be > 0

### Critical Numeric Thresholds:
- **Discount**: Keep between 0-20% for PASSED status (20-30% = WARNING, >30% = FAILED)
- **Probability**: Keep >= 50% for PASSED status (25-50% = WARNING, <25% = FAILED)
- **Quantity**: Keep >= 1,000 for PASSED status in minimum threshold check (>= 10,000 recommended for enterprise tier)

### Should-Have Fields (Warnings if missing, but won't fail):
- `region`
- `industry`
- `unit_of_measure`
- `currency`
- `term_length`
- `close_date`
- `data_residency`
- `master_terms`
- `list_price` and `net_price` (both needed for consistency)

## Alternative Product Examples

### Example 1: Email Protection (Mid-market)
```
Working on a quote for TechStart Inc - they're a tech company, mid-market size, in North America. New business opportunity. 

They're looking at Email Protection, need about 5,000 seats. Base price is $50K, offering 10% discount which brings it to $45K USD. One year term starting February, planning to close early March. Probability is probably around 60% - still in early discussions but looking good. Annual billing. US East region, standard MSA.
```

**Alternative format:**

```
TechStart Inc quote - Mid-market tech company, NA region. New business deal for Email Protection, 5K seats. $50K list, 10% off = $45K net. 12 month contract, Feb start, March close. 60% probability. Annual upfront, US East, standard terms.
```

### Example 2: Advanced Threat Protection (Enterprise)
```
GlobalBank Corp - they're expanding their security stack. Large Enterprise financial services client in EMEA. 

They want Advanced Threat Protection, around 12,000 seats. List price is €75K, approved 18% discount so net comes to €61,500. They're committing to a 3 year term starting March 1st, target close is mid-April. I'd put this at 70% probability - they're pretty committed. Annual upfront billing, EU West for data residency, standard MSA terms. Direct deal.
```

**Alternative format:**

```
GlobalBank expansion quote: Large Enterprise, Financial Services, EMEA. Advanced Threat Protection for 12K seats. €75K list, 18% discount = €61.5K net. 36 month term, starts March 1, closes April 15. 70% confidence. EU West, annual upfront, standard terms.
```

## Incomplete Quote Examples (Will Flag Validation Issues)

These examples demonstrate realistic incomplete quotes that will trigger validation failures or warnings. Use these to test the validation system.

### Example 1: Missing Critical Fields
```
Quick quote for some startup called NewCo - they want Email Protection. Small deal, maybe 500 seats? Not sure about pricing yet, just need something rough. Think they want to start next month.
```

**Expected Validation Issues:**
- ❌ **FAIL**: Missing `company_id` (company "NewCo" likely doesn't exist in database)
- ❌ **FAIL**: Missing `primary_sku` (no SKU specified)
- ❌ **FAIL**: Missing `quantity` or quantity < 1 (vague "maybe 500 seats" may not be extracted properly)
- ❌ **FAIL**: Missing `total_value` (no pricing information)
- ⚠️ **WARNING**: Missing `region`, `industry`, `segment`
- ⚠️ **WARNING**: Missing `term_length`, `close_date`, `currency`
- ⚠️ **WARNING**: Missing `probability`, `data_residency`, `master_terms`
- **Status**: `auto-fail` (multiple critical fields missing)

### Example 2: Excessive Discount & Low Probability
```
BigCorp wants Enterprise DLP renewal. They're asking for a 35% discount, which I think we can do. Deal size is probably around $200K after discount. They're not super committed though, maybe 15% chance they'll sign. Looking to start in Q2.
```

**Expected Validation Issues:**
- ❌ **FAIL**: Discount 35% > 30% threshold (requires VP approval - FAILED)
- ❌ **FAIL**: Probability 15% < 25% threshold (low probability - FAILED)
- ⚠️ **WARNING**: Missing specific `close_date` ("Q2" is vague)
- ⚠️ **WARNING**: Missing `term_length` (renewal details not specified)
- ⚠️ **WARNING**: Missing `region`, `industry`, `segment`
- ⚠️ **WARNING**: Missing `data_residency`, `master_terms`
- **Status**: `auto-fail` (discount and probability both failed)

### Example 3: Very Low Quantity & Missing Company Match
```
Quote for DataSecure LLC - Email Protection, 250 seats. Small business, $15K deal. One year term. Still working out the details.
```

**Expected Validation Issues:**
- ❌ **FAIL**: Missing `company_id` (company may not exist)
- ⚠️ **WARNING**: Quantity 250 < 1,000 minimum threshold (below recommended minimum)
- ⚠️ **WARNING**: Missing `region`, `industry`, `segment`
- ⚠️ **WARNING**: Missing `close_date`, `probability`
- ⚠️ **WARNING**: Missing `currency`, `list_price`, `net_price` (price consistency check)
- ⚠️ **WARNING**: Missing `data_residency`, `master_terms`
- **Status**: `flag-review` or `auto-fail` (depending on company match)

### Example 4: Missing Multiple Required Fields
```
Need a quote for Advanced Threat Protection. Customer is in Europe, about 8,000 seats. Not sure about the company name exactly - might be GlobalTech or GlobalTech Industries.
```

**Expected Validation Issues:**
- ❌ **FAIL**: Missing `company_id` (unclear company name, may not match)
- ⚠️ **WARNING**: Missing `opportunity_type` (New Business vs Renewal unclear)
- ⚠️ **WARNING**: Missing `region` specificity ("Europe" is vague)
- ⚠️ **WARNING**: Missing `industry`, `segment`
- ⚠️ **WARNING**: Missing pricing details (`total_value`, `list_price`, `net_price`, `discount_percentage`)
- ⚠️ **WARNING**: Missing `term_length`, `close_date`, `probability`
- ⚠️ **WARNING**: Missing `currency`, `data_residency`, `master_terms`
- **Status**: `auto-fail` (missing company match and critical pricing info)

### Example 5: Vague Everything (Worst Case)
```
Customer inquiry about security products. They mentioned something about email protection but details are unclear. Need a placeholder quote to start the conversation.
```

**Expected Validation Issues:**
- ❌ **FAIL**: Missing `company_id` (no company specified)
- ❌ **FAIL**: Missing `product_family` (vague "security products")
- ❌ **FAIL**: Missing `primary_sku`
- ❌ **FAIL**: Missing `quantity`
- ❌ **FAIL**: Missing `total_value`
- ⚠️ **WARNING**: Missing almost all optional fields
- **Status**: `auto-fail` (all critical fields missing)

## Template for Customization

The examples above show realistic ways sales reps might input quote requests. Key information can be provided in various natural formats:

### Natural Input Patterns:

**Conversational style:**
- "Need a quote for [Company] - they're [industry], [segment], [region]"
- "Working on a quote for [Company], [industry] company, [segment] size"
- "[Company] wants a quote for [product], about [quantity] seats"

**Quick note style:**
- "[Company] - [Product] quote - [quantity] seats, [discount]% off, [term] year contract"
- "Quote: [Company], [Product], [quantity], [discount]%, [probability]% probability"

**Voice dictation style:**
- "[Company] is looking at [Product] for approximately [quantity]. List price is [amount], giving them [discount] percent off. They want a [term] year term starting [date]."

### Required Information (can be stated naturally):

- **Company**: "Acme Corp", "for Acme Corporation", "Acme"
- **Industry**: "Financial Services", "tech company", "healthcare", "banking"
- **Region**: "North America", "NA", "EMEA", "Europe", "APAC"
- **Segment**: "Enterprise", "Large Enterprise", "Mid-market", "SMB"
- **Product**: "Enterprise DLP", "Email Protection", "Advanced Threat Protection"
- **Quantity**: "15,000 seats", "15K protected mailboxes", "fifteen thousand users"
- **Pricing**: "$120K list with 15% discount", "€75K base, 18% off", "$102K net price"
- **Terms**: "2 year term", "24 months", "three year contract starting March"
- **Probability**: "75% probability", "high confidence", "maybe 60%", "looking good"

### Product Mappings:
- `Enterprise DLP` → SKU: `SKU0026`
- `Email Protection` → SKU: `EML-ENT-PROT-5K`
- `Advanced Threat Protection` → SKU: `ATP-ENT-5K`

The agent is smart enough to extract key information even when presented conversationally!

## Important Notes

### Company Matching
⚠️ **CRITICAL**: The quote agent will try to match the company name to an existing company in the database. If the company doesn't exist, `company_id` will be set to `null`, which will cause the "Legal entity validation" check to **FAIL**.

To ensure the quote passes all validations:
1. Use a company name that exists in your database, OR
2. Create the company first before generating the quote, OR
3. The system may auto-create companies, but verify this behavior

### Pricing Calculation
The pricing in these examples uses the product base prices from the system:
- Enterprise DLP: $120,000 base price
- Email Protection: $50,000 base price  
- Advanced Threat Protection: $75,000 base price

When the agent processes the quote, it will:
- Apply the specified discount percentage
- Calculate `net_price` = `list_price` × (1 - discount/100)
- Set `total_value` = `net_price`

### Quantity and Unit of Measure
For the quantity validation to pass optimally:
- **Minimum**: 1,000 units (passes basic check)
- **Recommended**: 10,000+ units (qualifies for enterprise tier and passes all thresholds)
- **Unit of Measure**: Common values include "Seats", "Licenses", "Protected Mailboxes", "Users"

## Expected Outcome

When this prompt is processed by the quote generation agent, it should result in:
- **Status**: `auto-accept` (no failures, minimal warnings)
- **Validation Pass Rate**: 100% or near 100%
- **All Critical Checks**: PASSED
- **Warnings**: Minimal (only for non-critical optional fields if any are omitted)

### Validation Status Breakdown:
- ✅ **24 validation rules** across 6 categories
- ✅ **All must-pass checks**: PASSED (company_id, primary_sku, product_family, quantity, total_value)
- ✅ **Numeric thresholds**: All within optimal ranges
- ✅ **Presence checks**: All critical fields populated
- ✅ **Final status**: `auto-accept` (no failures detected)

## Summary: Perfect vs Incomplete Quotes

| Aspect | Perfect Quote | Incomplete Quote Examples |
|--------|--------------|--------------------------|
| **Company Match** | ✅ Company exists in DB | ❌ New/unclear company name |
| **Product Info** | ✅ Product family + SKU specified | ❌ Missing SKU or vague product |
| **Quantity** | ✅ 15,000 (>= 10,000) | ⚠️ 250 or 500 (< 1,000 threshold) |
| **Pricing** | ✅ List price, discount, net price all specified | ❌ Missing pricing details |
| **Discount** | ✅ 15% (within 0-20% range) | ❌ 35% (>30% fails validation) |
| **Probability** | ✅ 75% (>= 50% passes) | ❌ 15% (<25% fails validation) |
| **Term Details** | ✅ Complete term info with dates | ⚠️ Missing term length or close date |
| **Region/Industry** | ✅ Clearly specified | ⚠️ Missing or vague |
| **Final Status** | ✅ `auto-accept` | ❌ `auto-fail` or ⚠️ `flag-review` |

