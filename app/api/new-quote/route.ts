import { NextRequest, NextResponse } from 'next/server';
import type { Database } from '@/integrations/supabase/types';
import { createClient } from '@supabase/supabase-js';
import { OpenAIQuoteAgent } from '@/lib/openai-quote-agent';
import { MCPServer } from '@/lib/mcp-server';
import { aiLogger } from '@/lib/ai-logger';
import { aiRateLimiter } from '@/lib/ai-rate-limiter';

// Set maximum duration for this route (5 minutes for Vercel Pro/Enterprise)
// This allows the OpenAI API call to complete even if it takes longer
export const maxDuration = 300; // 5 minutes in seconds

type QuoteInsert = Database['public']['Tables']['quotes']['Insert'];

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const supabase = createClient<Database>(supabaseUrl, supabaseKey);

// Mock quote data for testing
const mockQuotes: any[] = [];

// AI Agent processing function using OpenAI with structured outputs
async function processNaturalLanguageInput(
  text: string,
  options: {
    userId?: string;
    organizationId?: string;
    ipAddress?: string;
  } = {}
) {
  const correlationId = aiLogger.generateCorrelationId();
  
  try {
    aiLogger.info('Processing natural language input with OpenAI agent', {
      correlationId,
      inputLength: text.length,
    });
    
    // Use the OpenAI Quote Agent with structured outputs (now includes all enterprise features)
    const result = await OpenAIQuoteAgent.processQuoteInput(text, options);
    
    aiLogger.info('OpenAI agent processed quote successfully', {
      correlationId,
      quoteId: result.quote.id,
      fieldsExtracted: result.extractedFields.found.length,
      totalFields: result.extractedFields.found.length + result.extractedFields.missing.length,
      confidence: result.extractedFields.confidence,
    });
    
    return result;
    
  } catch (error) {
    aiLogger.error('OpenAI Agent processing error', error as Error, {
      correlationId,
    });
    throw error;
  }
}

// Helper functions
function extractNumberFromText(text: string, pattern: RegExp): number {
  const match = text.match(pattern);
  return match && match[1] ? parseFloat(match[1].replace(/,/g, '')) : 0;
}

function extractFromText(text: string, pattern: RegExp): string | null {
  const match = text.match(pattern);
  return match ? match[0] : null;
}

function extractDateFromText(text: string): string | null {
  const dateMatch = text.match(/(?:december|january|february|march|april|may|june|july|august|september|october|november)\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}/gi);
  if (dateMatch) {
    // Simple date parsing - in a real implementation, you'd use a proper date parser
    return '2024-12-31';
  }
  return null;
}

export async function POST(request: NextRequest) {
  const correlationId = aiLogger.generateCorrelationId();
  const ipAddress = request.headers.get('x-forwarded-for') || 
                    request.headers.get('x-real-ip') || 
                    'unknown';
  
  try {
    const body = await request.json();
    
    // Extract user context (if available from auth)
    const userId = body.userId || undefined;
    const organizationId = body.organizationId || undefined;
    
    // Check if this is agent processing mode
    if (body.mode === 'agent_processing' && body.natural_language_input) {
      // Rate limiting check
      const rateLimitResult = aiRateLimiter.checkRateLimit({
        userId,
        organizationId,
        ipAddress,
      });

      if (!rateLimitResult.allowed) {
        aiLogger.warn('Rate limit exceeded in API route', {
          correlationId,
          userId,
          ipAddress,
          remaining: rateLimitResult.remaining,
          limit: rateLimitResult.limit,
        });

        return NextResponse.json(
          {
            error: 'Rate limit exceeded',
            message: `Too many requests. Please try again after ${new Date(rateLimitResult.resetAt).toISOString()}`,
            resetAt: rateLimitResult.resetAt,
            remaining: rateLimitResult.remaining,
            limit: rateLimitResult.limit,
          },
          {
            status: 429,
            headers: {
              'X-RateLimit-Limit': rateLimitResult.limit.toString(),
              'X-RateLimit-Remaining': rateLimitResult.remaining.toString(),
              'X-RateLimit-Reset': rateLimitResult.resetAt.toString(),
            },
          }
        );
      }

      const result = await processNaturalLanguageInput(body.natural_language_input, {
        userId,
        organizationId,
        ipAddress,
      });
      
      // Insert quote into Supabase database with status 'draft'
      try {
        aiLogger.info('Inserting quote into database', {
          correlationId,
          quoteId: result.quote.id,
        });
        
        const { data, error } = await supabase
          .from('quotes')
          .insert([result.quote])
          .select()
          .single();

        if (error) {
          aiLogger.error('Supabase insert error', error, {
            correlationId,
            quoteId: result.quote.id,
          });
          throw new Error(`Failed to save quote to database: ${error.message}`);
        }

        aiLogger.info('Quote inserted successfully', {
          correlationId,
          quoteId: result.quote.id,
          databaseId: data.id,
        });
        
        return NextResponse.json({
          message: 'Quote processed successfully by OpenAI agent with structured outputs and saved to database',
          quote: result.quote,
          extractedFields: result.extractedFields,
          chainOfThought: result.chainOfThought,
          databaseId: data.id,
          correlationId,
          agentType: 'OpenAI with Enterprise Features',
          mcpContext: 'MCP Server provided contextual data for enhanced processing',
          note: 'Quote saved to Supabase with status: draft (processed by OpenAI agent)'
        }, { 
          status: 201,
          headers: {
            'X-Correlation-ID': correlationId,
          },
        });

      } catch (dbError) {
        aiLogger.error('Database error', dbError as Error, {
          correlationId,
          quoteId: result.quote.id,
        });
        
        return NextResponse.json({
          error: 'Failed to save quote to database',
          details: dbError instanceof Error ? dbError.message : 'Unknown error',
          correlationId,
          quote: result.quote,
          extractedFields: result.extractedFields,
          chainOfThought: result.chainOfThought,
          agentType: 'OpenAI with Enterprise Features',
          note: 'Quote processed by OpenAI agent but not saved to database due to error'
        }, { 
          status: 500,
          headers: {
            'X-Correlation-ID': correlationId,
          },
        });
      }
    }
    
    // Original validation logic for direct API calls
    const { id, opportunity_type, total_value, status } = body;
    
    if (!id || !opportunity_type || !total_value || !status) {
      return NextResponse.json(
        { error: 'Missing required fields: id, opportunity_type, total_value, status' },
        { status: 400 }
      );
    }

    // Validate opportunity_type enum
    const validOpportunityTypes = ['New Business', 'Expansion', 'Renewal'];
    if (!validOpportunityTypes.includes(opportunity_type)) {
      return NextResponse.json(
        { error: 'Invalid opportunity_type. Must be one of: New Business, Expansion, Renewal' },
        { status: 400 }
      );
    }

    // Validate status enum
    const validStatuses = ['auto-accept', 'auto-fail', 'flag-review', 'draft'];
    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status. Must be one of: auto-accept, auto-fail, flag-review, draft' },
        { status: 400 }
      );
    }

    // Validate total_value is a number
    if (typeof total_value !== 'number' || total_value < 0) {
      return NextResponse.json(
        { error: 'total_value must be a positive number' },
        { status: 400 }
      );
    }

    // Check if quote ID already exists
    if (mockQuotes.find(quote => quote.id === id)) {
      return NextResponse.json(
        { error: 'Quote with this ID already exists' },
        { status: 409 }
      );
    }

    // Create mock quote data
    const mockQuote = {
      id,
      opportunity_type,
      total_value,
      status,
      creation_status: 'to_be_reviewed',
      // Optional fields from request body
      account_executive_id: body.account_executive_id || null,
      company_id: body.company_id || null,
      billing_cadence: body.billing_cadence || null,
      channel: body.channel || null,
      close_date: body.close_date || null,
      competitor: body.competitor || null,
      currency: body.currency || null,
      data_residency: body.data_residency || null,
      discount_percentage: body.discount_percentage || null,
      dpa_flag: body.dpa_flag || null,
      industry: body.industry || null,
      list_price: body.list_price || null,
      master_terms: body.master_terms || null,
      net_price: body.net_price || null,
      price_book: body.price_book || null,
      primary_sku: body.primary_sku || null,
      probability: body.probability || null,
      product_family: body.product_family || null,
      promo_eligibility: body.promo_eligibility || null,
      quantity: body.quantity || null,
      region: body.region || null,
      segment: body.segment || null,
      term_end: body.term_end || null,
      term_length: body.term_length || null,
      term_start: body.term_start || null,
      total_validations: body.total_validations || null,
      unit_of_measure: body.unit_of_measure || null,
      validations_passed: body.validations_passed || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // Add to mock storage
    mockQuotes.push(mockQuote);

    console.log(`✅ Mock quote created: ${id}`);
    console.log(`📊 Total mock quotes: ${mockQuotes.length}`);

    return NextResponse.json(
      { 
        message: 'Quote created successfully (MOCK MODE)', 
        quote: mockQuote 
      },
      { status: 201 }
    );

  } catch (error) {
    aiLogger.error('Error in POST /api/new-quote', error as Error, {
      correlationId,
      ipAddress,
    });
    
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const statusCode = errorMessage.includes('Rate limit') ? 429 :
                       errorMessage.includes('Security') ? 400 :
                       errorMessage.includes('Validation') ? 400 : 500;
    
    return NextResponse.json(
      { 
        error: 'Internal server error', 
        details: errorMessage,
        correlationId,
      },
      { 
        status: statusCode,
        headers: {
          'X-Correlation-ID': correlationId,
        },
      }
    );
  }
}

// GET endpoint to retrieve mock quotes (for testing)
export async function GET() {
  return NextResponse.json({
    message: 'Mock quotes retrieved successfully',
    quotes: mockQuotes,
    count: mockQuotes.length
  });
}
