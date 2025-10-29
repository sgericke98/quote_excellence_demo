import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const supabase = createClient<Database>(supabaseUrl, supabaseKey);

export interface CompanyContext {
  id: string;
  name: string;
  industry: string | null;
  region: string | null;
  segment: string | null;
  existingQuotes: number;
  lastQuoteDate: string | null;
  averageDealSize: number | null;
  preferredProducts: string[];
}

export interface ProductContext {
  productFamily: string;
  sku: string;
  listPrice: number;
  description: string;
  targetSegments: string[];
  commonDiscounts: {
    segment: string;
    minDiscount: number;
    maxDiscount: number;
  }[];
}

export interface AccountExecutiveContext {
  id: string;
  name: string;
  email: string | null;
  region: string | null;
  isActive: boolean;
  quoteCount: number;
  averageDealSize: number | null;
  specialties: string[];
}

export interface QuoteContext {
  companyId: string;
  productFamily: string;
  historicalDiscounts: number[];
  competitorAnalysis: string[];
  pricingRecommendations: {
    suggestedDiscount: number;
    reasoning: string;
  };
}

/**
 * MCP Server for providing contextual data to the AI agent
 * This server acts as a bridge between the AI agent and the database,
 * providing structured context about companies, products, and historical data
 */
export class MCPServer {
  
  /**
   * Get comprehensive company context including historical data
   */
  static async getCompanyContext(companyName?: string): Promise<CompanyContext[]> {
    try {
      let query = supabase
        .from('companies')
        .select(`
          id,
          name,
          industry,
          region,
          segment,
          quotes!inner(
            id,
            total_value,
            created_at,
            product_family
          )
        `);
      
      if (companyName) {
        query = query.ilike('name', `%${companyName}%`);
      }
      
      const { data, error } = await query
        .eq('quotes.creation_status', 'approved')
        .limit(20);
      
      if (error) {
        console.error('Error fetching company context:', error);
        return [];
      }
      
      return (data || []).map(company => {
        const quotes = company.quotes || [];
        const totalValue = quotes.reduce((sum: number, quote: any) => sum + (quote.total_value || 0), 0);
        const productFamilies = [
          ...new Set(
            quotes
              .map((quote: any) => quote.product_family)
              .filter((family): family is string => typeof family === 'string' && family.length > 0)
          )
        ];
        
        return {
          id: company.id,
          name: company.name,
          industry: company.industry,
          region: company.region,
          segment: company.segment,
          existingQuotes: quotes.length,
          lastQuoteDate: quotes.length > 0 ? quotes[quotes.length - 1].created_at : null,
          averageDealSize: quotes.length > 0 ? totalValue / quotes.length : null,
          preferredProducts: productFamilies
        };
      });
      
    } catch (error) {
      console.error('Error in getCompanyContext:', error);
      return [];
    }
  }
  
  /**
   * Get product context including pricing and segment information
   */
  static async getProductContext(): Promise<ProductContext[]> {
    // This would typically come from a products table, but for now we'll use static data
    // In a real implementation, this would be stored in the database
    return [
      {
        productFamily: 'Enterprise DLP',
        sku: 'SKU0026',
        listPrice: 120000,
        description: 'Enterprise Data Loss Prevention solution with advanced threat protection',
        targetSegments: ['Enterprise', 'Large Enterprise'],
        commonDiscounts: [
          { segment: 'Enterprise', minDiscount: 15, maxDiscount: 25 },
          { segment: 'Large Enterprise', minDiscount: 20, maxDiscount: 30 }
        ]
      },
      {
        productFamily: 'Email Protection',
        sku: 'EML-ENT-PROT-5K',
        listPrice: 50000,
        description: 'Core email protection with threat detection and response',
        targetSegments: ['Enterprise', 'Mid-market', 'SMB'],
        commonDiscounts: [
          { segment: 'Enterprise', minDiscount: 10, maxDiscount: 20 },
          { segment: 'Mid-market', minDiscount: 8, maxDiscount: 15 },
          { segment: 'SMB', minDiscount: 5, maxDiscount: 12 }
        ]
      },
      {
        productFamily: 'Advanced Threat Protection',
        sku: 'ATP-ENT-5K',
        listPrice: 75000,
        description: 'Advanced threat protection with AI-powered detection',
        targetSegments: ['Enterprise', 'Large Enterprise'],
        commonDiscounts: [
          { segment: 'Enterprise', minDiscount: 12, maxDiscount: 22 },
          { segment: 'Large Enterprise', minDiscount: 18, maxDiscount: 28 }
        ]
      }
    ];
  }
  
  /**
   * Get account executive context including performance metrics
   */
  static async getAccountExecutiveContext(): Promise<AccountExecutiveContext[]> {
    try {
      const { data, error } = await supabase
        .from('account_executives')
        .select(`
          id,
          name,
          email,
          region,
          is_active,
          quotes!inner(
            id,
            total_value,
            product_family
          )
        `)
        .eq('is_active', true)
        .eq('quotes.creation_status', 'approved')
        .limit(20);
      
      if (error) {
        console.error('Error fetching account executive context:', error);
        return [];
      }
      
      return (data || []).map(ae => {
        const quotes = ae.quotes || [];
        const totalValue = quotes.reduce((sum: number, quote: any) => sum + (quote.total_value || 0), 0);
        const specialties = [
          ...new Set(
            quotes
              .map((quote: any) => quote.product_family)
              .filter((family): family is string => typeof family === 'string' && family.length > 0)
          )
        ];
        
        return {
          id: ae.id,
          name: ae.name,
          email: ae.email,
          region: ae.region,
          isActive: ae.is_active || false,
          quoteCount: quotes.length,
          averageDealSize: quotes.length > 0 ? totalValue / quotes.length : null,
          specialties: specialties
        };
      });
      
    } catch (error) {
      console.error('Error in getAccountExecutiveContext:', error);
      return [];
    }
  }
  
  /**
   * Get comprehensive quote context for a specific company and product
   */
  static async getQuoteContext(companyId: string, productFamily: string): Promise<QuoteContext | null> {
    try {
      // Get historical quotes for this company and product
      const { data: historicalQuotes, error } = await supabase
        .from('quotes')
        .select('discount_percentage, competitor, total_value')
        .eq('company_id', companyId)
        .eq('product_family', productFamily)
        .eq('creation_status', 'approved')
        .not('discount_percentage', 'is', null)
        .limit(10);
      
      if (error) {
        console.error('Error fetching historical quotes:', error);
        return null;
      }
      
      const discounts = (historicalQuotes || []).map(q => q.discount_percentage || 0);
      const competitors = [
        ...new Set(
          (historicalQuotes || [])
            .map(q => q.competitor)
            .filter((competitor): competitor is string => typeof competitor === 'string' && competitor.length > 0)
        )
      ];
      
      // Calculate suggested discount based on historical data
      const avgDiscount = discounts.length > 0 ? discounts.reduce((a, b) => a + b, 0) / discounts.length : 15;
      const suggestedDiscount = Math.min(Math.max(avgDiscount, 10), 30); // Clamp between 10-30%
      
      return {
        companyId,
        productFamily,
        historicalDiscounts: discounts,
        competitorAnalysis: competitors,
        pricingRecommendations: {
          suggestedDiscount,
          reasoning: discounts.length > 0 
            ? `Based on ${discounts.length} historical deals with average discount of ${avgDiscount.toFixed(1)}%`
            : 'Using default discount based on product family and company segment'
        }
      };
      
    } catch (error) {
      console.error('Error in getQuoteContext:', error);
      return null;
    }
  }
  
  /**
   * Get all contextual data for the AI agent
   */
  static async getAllContext(): Promise<{
    companies: CompanyContext[];
    products: ProductContext[];
    accountExecutives: AccountExecutiveContext[];
  }> {
    const [companies, products, accountExecutives] = await Promise.all([
      this.getCompanyContext(),
      this.getProductContext(),
      this.getAccountExecutiveContext()
    ]);
    
    return {
      companies,
      products,
      accountExecutives
    };
  }
  
  /**
   * Search for a specific company by name
   */
  static async searchCompany(companyName: string): Promise<CompanyContext | null> {
    const companies = await this.getCompanyContext(companyName);
    return companies.length > 0 ? companies[0] : null;
  }
  
  /**
   * Get pricing recommendations for a specific company and product combination
   */
  static async getPricingRecommendation(companyId: string, productFamily: string): Promise<{
    suggestedDiscount: number;
    reasoning: string;
    historicalData: {
      averageDiscount: number;
      dealCount: number;
      competitors: string[];
    };
  }> {
    const quoteContext = await this.getQuoteContext(companyId, productFamily);
    
    if (quoteContext) {
      return {
        suggestedDiscount: quoteContext.pricingRecommendations.suggestedDiscount,
        reasoning: quoteContext.pricingRecommendations.reasoning,
        historicalData: {
          averageDiscount: quoteContext.historicalDiscounts.length > 0 
            ? quoteContext.historicalDiscounts.reduce((a, b) => a + b, 0) / quoteContext.historicalDiscounts.length 
            : 15,
          dealCount: quoteContext.historicalDiscounts.length,
          competitors: quoteContext.competitorAnalysis
        }
      };
    }
    
    // Fallback to default recommendations
    return {
      suggestedDiscount: 15,
      reasoning: 'No historical data available, using default discount',
      historicalData: {
        averageDiscount: 15,
        dealCount: 0,
        competitors: []
      }
    };
  }
}
