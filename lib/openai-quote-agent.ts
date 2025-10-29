import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { MCPServer } from './mcp-server';
import type { ProductContext } from './mcp-server';
import { getOpenAIClient } from './openai-client';

// Initialize OpenAI client
const openai = getOpenAIClient();

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const supabase = createClient<Database>(supabaseUrl, supabaseKey);

type QuoteInsert = Database['public']['Tables']['quotes']['Insert'];

// Define the structured output schema for quote processing
const quoteProcessingSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    quote_id: {
      type: "string",
      description: "Unique quote identifier in format Q-YYYY-NNNN"
    },
    company_name: {
      type: "string",
      description: "Name of the company for the quote"
    },
    company_id: {
      type: "string",
      description: "UUID of the company from the database, or null if not found",
      nullable: true
    },
    opportunity_type: {
      type: "string",
      enum: ["New Business", "Expansion", "Renewal"],
      description: "Type of business opportunity"
    },
    total_value: {
      type: "number",
      description: "Total value of the quote in USD"
    },
    product_family: {
      type: "string",
      description: "Primary product family (combine multiples with ' + ', e.g., 'Enterprise DLP + Email Protection')"
    },
    primary_sku: {
      type: "string",
      description: "Primary SKU for the product (combine multiples with ' + ' when applicable)"
    },
    quantity: {
      type: "number",
      description: "Number of licenses/seats/users",
      nullable: true
    },
    list_price: {
      type: "number",
      description: "List price per unit",
      nullable: true
    },
    discount_percentage: {
      type: "number",
      description: "Discount percentage applied",
      nullable: true
    },
    net_price: {
      type: "number",
      description: "Net price after discount",
      nullable: true
    },
    currency: {
      type: "string",
      description: "Currency code (e.g., USD, EUR, GBP)"
    },
    term_length: {
      type: "string",
      description: "Contract term length (e.g., '12 months', '24 months')"
    },
    term_start: {
      type: "string",
      format: "date",
      description: "Contract start date in YYYY-MM-DD format",
      nullable: true
    },
    term_end: {
      type: "string",
      format: "date",
      description: "Contract end date in YYYY-MM-DD format",
      nullable: true
    },
    close_date: {
      type: "string",
      format: "date",
      description: "Expected close date in YYYY-MM-DD format, or null if not specified",
      nullable: true
    },
    probability: {
      type: "number",
      minimum: 0,
      maximum: 100,
      description: "Probability of closing the deal (0-100)",
      nullable: true
    },
    industry: {
      type: "string",
      description: "Company industry sector",
      nullable: true
    },
    region: {
      type: "string",
      description: "Geographic region",
      nullable: true
    },
    segment: {
      type: "string",
      description: "Company segment (Enterprise, Mid-market, SMB)",
      nullable: true
    },
    master_terms: {
      type: "string",
      description: "Master terms agreement version",
      nullable: true
    },
    dpa_flag: {
      type: "string",
      description: "Data Processing Agreement flag",
      nullable: true
    },
    data_residency: {
      type: "string",
      description: "Data residency requirements",
      nullable: true
    },
    competitor: {
      type: "string",
      description: "Primary competitor mentioned",
      nullable: true
    },
    price_book: {
      type: "string",
      description: "Price book used",
      nullable: true
    },
    promo_eligibility: {
      type: "string",
      description: "Promotional eligibility status",
      nullable: true
    },
    billing_cadence: {
      type: "string",
      description: "Billing frequency (Annual upfront, Monthly, Quarterly)",
      nullable: true
    },
    channel: {
      type: "string",
      description: "Sales channel (Direct, Partner, Reseller)",
      nullable: true
    },
    unit_of_measure: {
      type: "string",
      description: "Unit of measure for pricing (Seats, Licenses, Users)",
      nullable: true
    },
    account_executive_id: {
      type: "string",
      description: "Account executive ID, or null if not specified",
      nullable: true
    },
    confidence_scores: {
      type: "object",
      description: "Confidence scores for each extracted field (0-1)",
      additionalProperties: false,
      properties: {
        company_name: { type: "number", minimum: 0, maximum: 1 },
        opportunity_type: { type: "number", minimum: 0, maximum: 1 },
        total_value: { type: "number", minimum: 0, maximum: 1 },
        product_family: { type: "number", minimum: 0, maximum: 1 },
        discount_percentage: { type: "number", minimum: 0, maximum: 1 },
        term_length: { type: "number", minimum: 0, maximum: 1 },
        close_date: { type: "number", minimum: 0, maximum: 1 }
      },
      required: [
        "company_name",
        "opportunity_type",
        "total_value",
        "product_family",
        "discount_percentage",
        "term_length",
        "close_date"
      ]
    },
    extracted_entities: {
      type: "object",
      description: "Raw entities extracted from the input",
      additionalProperties: false,
      properties: {
        company_name: { type: "string" },
        products: { type: "array", items: { type: "string" } },
        dates: { type: "array", items: { type: "string" } },
        amounts: { type: "array", items: { type: "number" } },
        percentages: { type: "array", items: { type: "number" } },
        contacts: { type: "array", items: { type: "string" } }
      },
      required: [
        "company_name",
        "products",
        "dates",
        "amounts",
        "percentages",
        "contacts"
      ]
    },
    chain_of_thought: {
      type: "array",
      description: "Step-by-step reasoning process",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          step: { type: "number" },
          action: { type: "string" },
          result: { type: "string" },
          timestamp: { type: "string", format: "date-time" }
        },
        required: ["step", "action", "result", "timestamp"]
      }
    },
    validation_errors: {
      type: "array",
      description: "List of validation errors found",
      items: { type: "string" }
    }
  },
  required: [
    "quote_id",
    "company_name",
    "company_id",
    "opportunity_type",
    "total_value",
    "product_family",
    "primary_sku",
    "quantity",
    "list_price",
    "discount_percentage",
    "net_price",
    "currency",
    "term_length",
    "term_start",
    "term_end",
    "close_date",
    "probability",
    "industry",
    "region",
    "segment",
    "master_terms",
    "dpa_flag",
    "data_residency",
    "competitor",
    "price_book",
    "promo_eligibility",
    "billing_cadence",
    "channel",
    "unit_of_measure",
    "account_executive_id",
    "confidence_scores",
    "extracted_entities",
    "chain_of_thought",
    "validation_errors"
  ]
} as const;

export interface QuoteProcessingResult {
  quote: QuoteInsert;
  extractedFields: {
    found: string[];
    missing: string[];
    confidence: number;
  };
  chainOfThought: Array<{
    step: number;
    action: string;
    result: string;
    timestamp: string;
  }>;
  message: string;
  parsedData: any;
}

export class OpenAIQuoteAgent {
  
  /**
   * Process natural language input using OpenAI GPT-5 with structured outputs
   */
  static async processQuoteInput(input: string): Promise<QuoteProcessingResult> {
    try {
      // Step 1: Get comprehensive context from MCP Server
      const mcpContext = await MCPServer.getAllContext();
      const companyContext = await MCPServer.getCompanyContext();
      const productContext = await MCPServer.getProductContext();
      const { nextQuoteId, lastApprovedQuoteId } = await this.getNextQuoteId();
      
      // Step 2: Call OpenAI with structured outputs
      const completion = await openai.chat.completions.create({
        model: "gpt-5", 
        messages: [
          {
            role: "system",
            content: `You are an expert sales quote processing agent. Your task is to extract structured quote information from natural language input.

COMPANY CONTEXT (from MCP Server):
${companyContext.map(c => `- ${c.name} (ID: ${c.id}, Industry: ${c.industry}, Region: ${c.region}, Segment: ${c.segment})
  Historical Quotes: ${c.existingQuotes}, Avg Deal Size: $${c.averageDealSize?.toLocaleString() || 'N/A'}, Preferred Products: ${c.preferredProducts.join(', ') || 'None'}`).join('\n')}

ACCOUNT EXECUTIVE CONTEXT (from MCP Server):
${mcpContext.accountExecutives.map(ae => `- ${ae.name} (ID: ${ae.id}, Email: ${ae.email}, Region: ${ae.region})
  Quote Count: ${ae.quoteCount}, Avg Deal Size: $${ae.averageDealSize?.toLocaleString() || 'N/A'}, Specialties: ${ae.specialties.join(', ') || 'None'}`).join('\n')}

PRODUCT CONTEXT (from MCP Server):
${productContext.map(p => `- ${p.productFamily} (SKU: ${p.sku}, List Price: $${p.listPrice.toLocaleString()})
  Target Segments: ${p.targetSegments.join(', ')}, Description: ${p.description}
  Discount Ranges: ${p.commonDiscounts.map(d => `${d.segment}: ${d.minDiscount}-${d.maxDiscount}%`).join(', ')}`).join('\n')}

PRICING INTELLIGENCE:
- When multiple products are requested, include all of them in product_family using " + " (e.g., "Enterprise DLP + Email Protection") and reflect all matching SKUs.
- Use historical data to suggest appropriate discounts
- Consider company segment and deal size for pricing
- Enterprise customers typically get 15-25% discount
- Large deals (>$500k) may qualify for higher discounts
- Renewals typically maintain similar discount levels

CONTRACT TERMS:
- Standard term: 12 months
- Enterprise customers often prefer 24-36 month terms
- Billing is typically annual upfront
- Data residency defaults to "US East" unless specified

QUOTE IDENTIFIER:
- The most recent approved quote ID is ${lastApprovedQuoteId ?? 'N/A (no approved quotes yet)'}.
- Always increment the numeric portion of the last approved quote ID while preserving its prefix.
- For this request, use the next sequential ID ${nextQuoteId} and output it exactly in the quote_id field.

ACCOUNT TEAM GUIDANCE:
- Match account executives using MCP context; when no match exists, set account_executive_id to null (not an empty string).

Your task:
1. Extract all relevant information from the input
2. Match company names to existing companies using MCP context
3. Calculate pricing based on product family, historical data, and discount guidelines
4. Determine appropriate contract terms based on company segment
5. Provide confidence scores for each field
6. Generate a detailed chain of thought showing your reasoning
7. Use MCP pricing recommendations when available

Always use the exact company IDs from the MCP context when available. If a company is not found, set company_id to null but still extract the company name.`
          },
          {
            role: "user",
            content: `Process this quote request: "${input}"`
          }
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "quote_processing",
            schema: quoteProcessingSchema,
            strict: true
          }
        }
      });

      const parsedData = JSON.parse(completion.choices[0].message.content || '{}');
      parsedData.quote_id = nextQuoteId;

      if (typeof parsedData.account_executive_id === "string" && parsedData.account_executive_id.trim() === "") {
        parsedData.account_executive_id = null;
      }

      this.consolidateProducts(parsedData, productContext);

      parsedData.term_start = this.sanitizeDate(parsedData.term_start);
      parsedData.term_end = this.sanitizeDate(parsedData.term_end);
      parsedData.close_date = this.sanitizeDate(parsedData.close_date);

      const computedTermEnd = this.computeTermEnd(parsedData.term_start, parsedData.term_length);
      if (computedTermEnd) {
        parsedData.term_end = this.sanitizeDate(computedTermEnd);
      }

      const normalizedProbability = this.normalizeProbability(parsedData.probability);
      parsedData.probability = normalizedProbability;

      const explicitDiscount = this.extractExplicitDiscount(input);
      if (explicitDiscount !== null) {
        const boundedDiscount = Math.max(0, Math.min(100, explicitDiscount));
        parsedData.discount_percentage = boundedDiscount;

        if (parsedData.confidence_scores && typeof parsedData.confidence_scores === "object") {
          parsedData.confidence_scores.discount_percentage = 1;
        }

        this.applyDiscountToPricing(parsedData, boundedDiscount);

        if (parsedData.chain_of_thought) {
          parsedData.chain_of_thought.push({
            step: parsedData.chain_of_thought.length + 1,
            action: "Applied user-requested discount",
            result: `Using explicit discount of ${boundedDiscount}% provided in the request.`,
            timestamp: new Date().toISOString()
          });
        }
      }
      
      // Step 3: Get pricing recommendations from MCP server if company and product are identified
      if (parsedData.company_id && parsedData.product_family) {
        try {
          const pricingRec = await MCPServer.getPricingRecommendation(parsedData.company_id, parsedData.product_family);
          
          // Add pricing context to chain of thought
          if (parsedData.chain_of_thought) {
            parsedData.chain_of_thought.push({
              step: parsedData.chain_of_thought.length + 1,
              action: "Applied MCP pricing intelligence",
              result: explicitDiscount !== null
                ? `Suggested discount: ${pricingRec.suggestedDiscount}% (${pricingRec.reasoning}). User-specified discount of ${Math.max(0, Math.min(100, explicitDiscount))}% remains applied.`
                : `Suggested discount: ${pricingRec.suggestedDiscount}% (${pricingRec.reasoning})`,
              timestamp: new Date().toISOString()
            });
          }
        } catch {
          // Ignore pricing recommendation failures; proceed with extracted data
        }
      }
      
      // Step 4: Validate the parsed data
      const validation = this.validateParsedData(parsedData);
      
      if (!validation.isValid) {
        throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
      }
      
      // Step 5: Convert to QuoteInsert format
      const quoteData: QuoteInsert = {
        id: parsedData.quote_id,
        company_id: parsedData.company_id,
        opportunity_type: parsedData.opportunity_type,
        total_value: parsedData.total_value,
        status: 'draft', // Set status to draft for AI-created quotes
        creation_status: 'to_be_reviewed',
        ai_chain_of_thought: parsedData.chain_of_thought || null,
        industry: parsedData.industry,
        region: parsedData.region,
        segment: parsedData.segment,
        currency: parsedData.currency,
        quantity: parsedData.quantity,
        list_price: parsedData.list_price,
        discount_percentage: parsedData.discount_percentage,
        net_price: parsedData.net_price,
        term_length: parsedData.term_length,
        close_date: parsedData.close_date,
        probability: parsedData.probability,
        product_family: parsedData.product_family,
        primary_sku: parsedData.primary_sku,
        billing_cadence: parsedData.billing_cadence,
        channel: parsedData.channel,
        data_residency: parsedData.data_residency,
        competitor: parsedData.competitor,
        dpa_flag: parsedData.dpa_flag,
        master_terms: parsedData.master_terms,
        price_book: parsedData.price_book,
        promo_eligibility: parsedData.promo_eligibility,
        term_start: parsedData.term_start,
        term_end: parsedData.term_end,
        unit_of_measure: parsedData.unit_of_measure,
        account_executive_id: parsedData.account_executive_id,
        validations_passed: 0,
        total_validations: 30,
      };
      
      // Step 6: Create extraction summary for UI
      const extractedFields = {
        found: Object.keys(parsedData.confidence_scores).filter(
          key => parsedData.confidence_scores[key] > 0.7
        ),
        missing: Object.keys(parsedData.confidence_scores).filter(
          key => parsedData.confidence_scores[key] <= 0.7
        ),
        confidence: Math.round(
          Object.values(parsedData.confidence_scores as Record<string, number>).reduce((a: number, b: number) => a + b, 0) / 
          Object.keys(parsedData.confidence_scores).length * 100
        )
      };
      
      if (parsedData.chain_of_thought) {
        console.info('Quote processing chain of thought:', parsedData.chain_of_thought);
      }

      return {
        quote: quoteData,
        extractedFields,
        chainOfThought: parsedData.chain_of_thought,
        message: `Successfully processed quote for ${parsedData.company_name} with ${extractedFields.confidence}% confidence.`,
        parsedData
      };
      
    } catch (error) {
      throw error;
    }
  }
  
  
  /**
   * Validate the parsed data from OpenAI
   */
  private static validateParsedData(data: any): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    if (!data.company_name) {
      errors.push('Company name is required');
    }
    
    if (!data.opportunity_type) {
      errors.push('Opportunity type is required');
    }
    
    if (!data.total_value || data.total_value <= 0) {
      errors.push('Total value must be greater than 0');
    }
    
    if (!data.product_family) {
      errors.push('Product family is required');
    }
    
    if (!data.term_length) {
      errors.push('Term length is required');
    }
    
    if (!data.quote_id) {
      errors.push('Quote ID is required');
    }
    
    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  private static computeTermEnd(termStart?: string | null, termLength?: string | null): string | null {
    if (!termStart || !termLength) {
      return null;
    }

    const startDate = new Date(termStart);
    if (Number.isNaN(startDate.getTime())) {
      return null;
    }

    const match = termLength.match(/(\d+)\s*(month|year)/i);
    if (!match) {
      return null;
    }

    let months = parseInt(match[1], 10);
    const unit = match[2].toLowerCase();
    if (Number.isNaN(months) || months <= 0) {
      return null;
    }

    if (unit.startsWith('year')) {
      months *= 12;
    }

    const endDate = new Date(Date.UTC(
      startDate.getUTCFullYear(),
      startDate.getUTCMonth(),
      startDate.getUTCDate()
    ));

    endDate.setUTCMonth(endDate.getUTCMonth() + months);

    return endDate.toISOString().slice(0, 10);
  }

  private static normalizeProbability(value: unknown): number | null {
    if (value === null || value === undefined) {
      return null;
    }

    const clampPercentage = (percentage: number): number => {
      if (!Number.isFinite(percentage)) {
        return 0;
      }

      const bounded = Math.min(Math.max(percentage, 0), 100);
      return Math.round(bounded);
    };

    if (typeof value === "number") {
      const scaled = value >= 0 && value <= 1 ? value * 100 : value;
      return clampPercentage(scaled);
    }

    if (typeof value === "string") {
      const cleaned = value.trim();
      if (cleaned.length === 0) {
        return null;
      }

      const match = cleaned.match(/-?\d+(?:\.\d+)?/);
      if (!match) {
        console.warn("normalizeProbability: unable to parse probability string", value);
        return null;
      }

      const numeric = Number(match[0]);
      if (!Number.isFinite(numeric)) {
        console.warn("normalizeProbability: non-numeric probability value", value);
        return null;
      }

      const hasPercentSymbol = cleaned.includes("%");
      const scaled = hasPercentSymbol || numeric > 1 ? numeric : numeric * 100;
      return clampPercentage(scaled);
    }

    console.warn("normalizeProbability: unsupported probability value", value);
    return null;
  }
  
  /**
   * Determine the next sequential quote ID using the latest approved quote in Supabase.
   */
  private static async getNextQuoteId(): Promise<{ nextQuoteId: string; lastApprovedQuoteId: string | null }> {
    try {
      const { data: approvedQuote, error: approvedError } = await supabase
        .from('quotes')
        .select('id, created_at')
        .eq('creation_status', 'approved')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (approvedError) {
        console.error('Error fetching last approved quote ID:', approvedError);
      }

      const { data: latestQuote, error: latestError } = await supabase
        .from('quotes')
        .select('id, created_at')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestError) {
        console.error('Error fetching latest quote ID:', latestError);
      }

      const lastApprovedId = approvedQuote?.id ?? null;
      const baseId = latestQuote?.id ?? lastApprovedId;

      if (!baseId) {
        const fallbackId = this.buildDefaultQuoteId();
        return { nextQuoteId: fallbackId, lastApprovedQuoteId: lastApprovedId };
      }

      const nextId = this.computeNextQuoteId(baseId);
      return { nextQuoteId: nextId, lastApprovedQuoteId: lastApprovedId };
    } catch (err) {
      console.error('Unexpected error determining next quote ID:', err);
      const fallbackId = this.buildDefaultQuoteId();
      return { nextQuoteId: fallbackId, lastApprovedQuoteId: null };
    }
  }

  private static computeNextQuoteId(lastId: string | null): string {
    if (!lastId) {
      return this.buildDefaultQuoteId();
    }

    const trimmedId = lastId.trim();

    const yearPattern = /^q-(\d{4})-(\d+)$/i;
    const simplePattern = /^q-(\d+)$/i;

    const yearMatch = trimmedId.match(yearPattern);
    if (yearMatch) {
      const [, yearStr, sequenceStr] = yearMatch;
      const sequenceLength = sequenceStr.length;
      const nextSequence = (parseInt(sequenceStr, 10) + 1).toString().padStart(sequenceLength, '0');
      return `Q-${yearStr}-${nextSequence}`;
    }

    const simpleMatch = trimmedId.match(simplePattern);
    if (simpleMatch) {
      const [, digits] = simpleMatch;
      const sequenceLength = digits.length;
      const nextSequence = (parseInt(digits, 10) + 1).toString().padStart(sequenceLength, '0');
      return `Q-${nextSequence}`;
    }

    const trailingDigitsMatch = trimmedId.match(/(\d+)(?!.*\d)/);
    if (trailingDigitsMatch) {
      const digits = trailingDigitsMatch[1];
      const sequenceLength = digits.length;
      const nextSequence = (parseInt(digits, 10) + 1).toString().padStart(sequenceLength, '0');
      const prefix = trimmedId.slice(0, trimmedId.lastIndexOf(digits));
      const normalizedPrefix = prefix ? prefix.toUpperCase() : 'Q-';
      return `${normalizedPrefix}${nextSequence}`;
    }

    return this.buildDefaultQuoteId();
  }

  private static buildDefaultQuoteId(): string {
    const year = new Date().getFullYear();
    return `Q-${year}-0001`;
  }

  private static consolidateProducts(parsedData: any, productContext: ProductContext[]): void {
    const catalog = Array.isArray(productContext) ? productContext : [];
    const productMap = new Map<string, { productFamily: string; sku?: string }>();

    const addCandidate = (candidate: unknown) => {
      if (candidate === null || candidate === undefined) {
        return;
      }

      if (typeof candidate === "string") {
        const segments = this.splitProductCandidates(candidate);
        segments.forEach(segment => {
          const resolved = this.resolveProduct(segment, catalog);
          if (resolved) {
            productMap.set(resolved.productFamily, resolved);
          }
        });
        return;
      }

      if (Array.isArray(candidate)) {
        candidate.forEach(value => addCandidate(value));
      }
    };

    addCandidate(parsedData.product_family);

    const extractedProducts = parsedData?.extracted_entities?.products;
    if (Array.isArray(extractedProducts)) {
      extractedProducts.forEach(item => addCandidate(item));
    }

    addCandidate(parsedData.secondary_products);
    addCandidate(parsedData.additional_products);
    addCandidate(parsedData.products);

    const productNames = Array.from(productMap.keys());

    if (productNames.length === 0) {
      if (typeof parsedData.product_family === "string") {
        const trimmed = parsedData.product_family.trim();
        parsedData.product_family = trimmed.length > 0 ? trimmed : null;
      } else {
        parsedData.product_family = null;
      }
      return;
    }

    parsedData.product_family = productNames.join(' + ');

    const skus = Array.from(productMap.values())
      .map(item => item.sku)
      .filter((sku): sku is string => typeof sku === "string" && sku.length > 0);

    if (skus.length > 0) {
      parsedData.primary_sku = skus.length === 1 ? skus[0] : skus.join(' + ');
    }
  }

  private static splitProductCandidates(text: string): string[] {
    if (typeof text !== "string") {
      return [];
    }

    const cleaned = text
      .replace(/[\n\r]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleaned) {
      return [];
    }

    return cleaned
      .split(/\s*(?:\+|,|\/|&|\bwith\b|\bplus\b|\bincluding\b|\balong with\b)\s*/i)
      .map(segment => segment.trim())
      .filter(segment => segment.length > 0);
  }

  private static resolveProduct(candidate: string, productContext: ProductContext[]): { productFamily: string; sku?: string } | null {
    if (!candidate) {
      return null;
    }

    const normalized = candidate
      .replace(/[^A-Za-z0-9/\-+&\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!normalized) {
      return null;
    }

    const lower = normalized.toLowerCase();

    const exact = productContext.find(product => product.productFamily.toLowerCase() === lower);
    if (exact) {
      return { productFamily: exact.productFamily, sku: exact.sku };
    }

    const contained = productContext.find(product => lower.includes(product.productFamily.toLowerCase()));
    if (contained) {
      return { productFamily: contained.productFamily, sku: contained.sku };
    }

    const containsCandidate = productContext.find(product => product.productFamily.toLowerCase().includes(lower));
    if (containsCandidate) {
      return { productFamily: containsCandidate.productFamily, sku: containsCandidate.sku };
    }

    const words = lower.split(' ').filter(Boolean);
    if (words.length > 1) {
      const wordMatch = productContext.find(product => {
        const productLower = product.productFamily.toLowerCase();
        return words.every(word => productLower.includes(word));
      });
      if (wordMatch) {
        return { productFamily: wordMatch.productFamily, sku: wordMatch.sku };
      }
    }

    const capitalized = normalized
      .split(' ')
      .filter(Boolean)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');

    return { productFamily: capitalized };
  }

  private static extractExplicitDiscount(text: string): number | null {
    if (typeof text !== "string") {
      return null;
    }

    const patterns = [
      /discount(?:\s+rate)?(?:\s+of)?\s+(\d+(?:\.\d+)?)\s*%/i,
      /(\d+(?:\.\d+)?)\s*%\s*(?:discount|off)/i,
      /(\d+(?:\.\d+)?)\s*(?:percent|percentage)\s+discount/i
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        const value = Number(match[1]);
        if (!Number.isNaN(value)) {
          return value;
        }
      }
    }

    const lowered = text.toLowerCase();
    const keywordIndex = lowered.indexOf("discount");
    if (keywordIndex >= 0) {
      const windowStart = Math.max(0, keywordIndex - 40);
      const windowEnd = Math.min(text.length, keywordIndex + 40);
      const windowText = text.slice(windowStart, windowEnd);
      const fallbackMatch = windowText.match(/(\d+(?:\.\d+)?)\s*%/);
      if (fallbackMatch) {
        const fallbackValue = Number(fallbackMatch[1]);
        if (!Number.isNaN(fallbackValue)) {
          return fallbackValue;
        }
      }
    }

    return null;
  }

  private static applyDiscountToPricing(parsedData: any, discountPercentage: number): void {
    const listPrice = typeof parsedData.list_price === "number" && Number.isFinite(parsedData.list_price)
      ? parsedData.list_price
      : null;
    const quantity = typeof parsedData.quantity === "number" && Number.isFinite(parsedData.quantity)
      ? parsedData.quantity
      : null;

    if (listPrice !== null) {
      const effectiveQuantity = quantity && quantity > 0 ? quantity : 1;
      const netPrice = listPrice * effectiveQuantity * (1 - discountPercentage / 100);
      const roundedNetPrice = Math.round(netPrice * 100) / 100;
      parsedData.net_price = roundedNetPrice;
      parsedData.total_value = roundedNetPrice;
      return;
    }

    if (typeof parsedData.net_price === "number" && Number.isFinite(parsedData.net_price)) {
      parsedData.total_value = parsedData.net_price;
      return;
    }

    if (typeof parsedData.total_value === "number" && Number.isFinite(parsedData.total_value)) {
      parsedData.net_price = parsedData.total_value;
    }
  }

  private static sanitizeDate(value: unknown): string | null {
    if (value === null || value === undefined) {
      return null;
    }

    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
    }

    if (typeof value !== "string") {
      return null;
    }

    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }

    const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!isoDatePattern.test(trimmed)) {
      return null;
    }

    const [yearStr, monthStr, dayStr] = trimmed.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);

    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
      return null;
    }

    if (year < 1900) {
      return null;
    }

    const date = new Date(`${trimmed}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) {
      return null;
    }

    const normalized = date.toISOString().slice(0, 10);
    return normalized === trimmed ? normalized : null;
  }
}
