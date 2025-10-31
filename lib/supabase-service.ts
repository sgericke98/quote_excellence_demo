import { createClient } from '@supabase/supabase-js';
import { supabaseClient } from './supabase-client';
import { ValidationService } from './validation-service';
import type { Database, Json } from '@/integrations/supabase/types';

type Quote = Database['public']['Tables']['quotes']['Row'];
// type QuoteWithDetails = Database['public']['Functions']['get_quotes_with_details']['Returns'][0]; // Function doesn't exist
type QuoteStatistics = Database['public']['Functions']['get_quote_statistics']['Returns'][0];
// type QuoteValidationResult = Database['public']['Functions']['get_quote_validation_results']['Returns'][0]; // Using dynamic validation now
type QuoteByAE = Database['public']['Functions']['get_quotes_by_account_executive']['Returns'][0];
type ValidationRuleRow = Database['public']['Tables']['validation_rules']['Row'];
type ValidationRuleInsert = Database['public']['Tables']['validation_rules']['Insert'];
type ValidationCategoryRow = Database['public']['Tables']['validation_categories']['Row'];
type ValidationRuleStatus = Database['public']['Enums']['validation_rule_status'];

const getServerSupabase = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error('Supabase environment variables are not configured');
  }

  return createClient<Database>(url, key);
};

const supabase = typeof window === 'undefined' ? getServerSupabase() : supabaseClient;

export interface QuoteData {
  id: string;
  accountName: string;
  accountExecutive: string;
  opportunityType: string;
  totalValue: string;
  status: 'auto-accept' | 'auto-fail' | 'flag-review';
  creationStatus: Database['public']['Enums']['quote_creation_status'];
  validationsPassed: number;
  totalValidations: number;
  approvedByDealDesk: boolean;
}

export class SupabaseService {
  // Get all quotes for server-side operations (no SSR check)
  static async getAllQuotesServerSide(): Promise<QuoteData[]> {
    try {
      console.log('🔍 SupabaseService - getAllQuotesServerSide called');
      
      const { data, error } = await supabase
        .from('quotes')
        .select(`
          id,
          opportunity_type,
          total_value,
          status,
          creation_status,
          approved_by_deal_desk,
          validations_passed,
          total_validations,
          companies(name),
          account_executives(name)
        `)
        .order('created_at', { ascending: false })
        .neq('status', 'draft');

      console.log('🔍 SupabaseService - Raw query result:', { data: data?.length, error });

      if (error) {
        console.error('Error fetching quotes:', error);
        return [];
      }

      if (!data) {
        console.log('🔍 SupabaseService - No data returned');
        return [];
      }

      console.log(`🔍 SupabaseService - Found ${data.length} quotes`);

      // Transform the data to match QuoteData interface
      const transformedQuotes = data.map((quote: any) => ({
        id: quote.id,
        accountName: quote.companies?.name || 'Unknown Account',
        accountExecutive: quote.account_executives?.name || 'Unknown AE',
        opportunityType: quote.opportunity_type || 'Unknown',
        totalValue: quote.total_value || '0',
        status: quote.status as 'auto-accept' | 'auto-fail' | 'flag-review',
        creationStatus: quote.creation_status ?? 'to_be_reviewed',
        validationsPassed: quote.validations_passed || 0,
        totalValidations: quote.total_validations || 0,
        approvedByDealDesk: quote.approved_by_deal_desk ?? false,
      }));

      console.log(`🔍 SupabaseService - Returning ${transformedQuotes.length} transformed quotes`);
      return transformedQuotes;
    } catch (error) {
      console.error('Error in getAllQuotesServerSide:', error);
      return [];
    }
  }

  // Get quotes with details using direct table queries
  static async getQuotesWithDetails(
    limit: number = 50,
    offset: number = 0,
    statusFilter?: 'auto-accept' | 'auto-fail' | 'flag-review'
  ): Promise<QuoteData[]> {
    // Skip during SSR
    if (typeof window === 'undefined') {
      return [];
    }

    let query = supabase
      .from('quotes')
      .select(`
        id,
        opportunity_type,
        total_value,
        status,
        creation_status,
        approved_by_deal_desk,
        validations_passed,
        total_validations,
        companies(name),
        account_executives(name)
      `)
      .range(offset, offset + limit - 1)
      .order('created_at', { ascending: false })
      .neq('status', 'draft');

    // Apply status filter if provided
    if (statusFilter) {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching quotes:', error);
      throw error;
    }

    return data?.map((quote: any) => ({
      id: quote.id,
      accountName: quote.companies?.name || 'Unknown Company',
      accountExecutive: quote.account_executives?.name || 'Unknown AE',
      opportunityType: quote.opportunity_type,
      totalValue: `$${quote.total_value?.toLocaleString() || '0'}`,
      status: quote.status,
      creationStatus: quote.creation_status ?? 'to_be_reviewed',
      validationsPassed: quote.validations_passed || 0,
      totalValidations: quote.total_validations || 0,
      approvedByDealDesk: quote.approved_by_deal_desk ?? false,
    })) || [];
  }

  // Get all quotes (for dashboard) - uses pagination to handle large datasets
  static async getAllQuotes(): Promise<QuoteData[]> {
    // Skip during SSR
    if (typeof window === 'undefined') {
      return [];
    }

    const allQuotes: QuoteData[] = [];
    const batchSize = 1000; // Process in batches of 1000
    let offset = 0;
    let hasMoreData = true;

    while (hasMoreData) {
      try {
        const { data, error } = await supabase
          .from('quotes')
          .select(`
            id,
            opportunity_type,
            total_value,
            status,
            creation_status,
            approved_by_deal_desk,
            validations_passed,
            total_validations,
            companies(name),
            account_executives(name)
          `)
          .range(offset, offset + batchSize - 1)
          .order('created_at', { ascending: false })
          .neq('status', 'draft');

        if (error) {
          console.error('Error fetching quotes batch:', error);
          throw error;
        }

        if (!data || data.length === 0) {
          hasMoreData = false;
        } else {
          const batchQuotes = data.map((quote: any) => ({
            id: quote.id,
            accountName: quote.companies?.name || 'Unknown Company',
            accountExecutive: quote.account_executives?.name || 'Unknown AE',
            opportunityType: quote.opportunity_type,
            totalValue: `$${quote.total_value?.toLocaleString() || '0'}`,
            status: quote.status,
            creationStatus: quote.creation_status ?? 'to_be_reviewed',
            validationsPassed: quote.validations_passed || 0,
          totalValidations: quote.total_validations || 0,
          approvedByDealDesk: quote.approved_by_deal_desk ?? false,
          }));

          allQuotes.push(...batchQuotes);
          offset += batchSize;

          // If we got fewer records than the batch size, we've reached the end
          if (data.length < batchSize) {
            hasMoreData = false;
          }

          console.log(`Fetched ${allQuotes.length} quotes so far...`);
        }
      } catch (error) {
        console.error('Error in getAllQuotes pagination:', error);
        throw error;
      }
    }

    console.log(`Successfully fetched all ${allQuotes.length} quotes`);
    return allQuotes;
  }

  // Get recent quotes
  static async getRecentQuotes(limit: number = 15): Promise<QuoteData[]> {
    return this.getQuotesWithDetails(limit, 0);
  }

  // Get draft quotes (for AI Quote Agent page)
  static async getDraftQuotes(limit: number = 50, offset: number = 0): Promise<QuoteData[]> {
    // Skip during SSR
    if (typeof window === 'undefined') {
      return [];
    }

    const { data, error } = await supabase
      .from('quotes')
      .select(`
        id,
        opportunity_type,
        total_value,
        status,
        creation_status,
        approved_by_deal_desk,
        validations_passed,
        total_validations,
        companies(name),
        account_executives(name)
      `)
      .eq('status', 'draft')
      .eq('creation_status', 'to_be_reviewed') // Only get draft quotes awaiting human review
      .range(offset, offset + limit - 1)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching draft quotes:', error);
      throw error;
    }

    return data?.map((quote: any) => ({
      id: quote.id,
      accountName: quote.companies?.name || 'Unknown Company',
      accountExecutive: quote.account_executives?.name || 'Unknown AE',
      opportunityType: quote.opportunity_type,
      totalValue: `$${quote.total_value?.toLocaleString() || '0'}`,
      status: quote.status,
      creationStatus: quote.creation_status ?? 'to_be_reviewed',
      validationsPassed: quote.validations_passed || 0,
      totalValidations: quote.total_validations || 0,
      approvedByDealDesk: quote.approved_by_deal_desk ?? false,
    })) || [];
  }

  // Get quote statistics
  static async getQuoteStatistics(): Promise<QuoteStatistics | null> {
    // Skip during SSR
    if (typeof window === 'undefined') {
      return null;
    }

    const { data, error } = await supabase.rpc('get_quote_statistics');

    if (error) {
      console.error('Error fetching quote statistics:', error);
      throw error;
    }

    return data?.[0] || null;
  }

  // Get quotes by account executive
  static async getQuotesByAccountExecutive(): Promise<QuoteByAE[]> {
    const { data, error } = await supabase.rpc('get_quotes_by_account_executive');

    if (error) {
      console.error('Error fetching quotes by account executive:', error);
      throw error;
    }

    return data || [];
  }

  // Get validation results for a specific quote - DEPRECATED: Now using dynamic validation
  // static async getQuoteValidationResults(quoteId: string): Promise<QuoteValidationResult[]> {
  //   const { data, error } = await supabase.rpc('get_quote_validation_results', {
  //     quote_id_param: quoteId
  //   });
  //
  //   if (error) {
  //     console.error('Error fetching quote validation results:', error);
  //     throw error;
  //   }
  //
  //   return data || [];
  // }

  // Get a specific quote with full details
  static async getQuoteById(quoteId: string): Promise<any> {
    console.log('🔍 SupabaseService - getQuoteById called with ID:', quoteId);
    
    const { data, error } = await supabase
      .from('quotes')
      .select(`
        *,
        companies(name, industry, region, segment),
        account_executives(name, email, region)
      `)
      .eq('id', quoteId)
      .single();

    console.log('🔍 SupabaseService - Raw Supabase response:', { data, error });

    if (error) {
      console.error('🔍 SupabaseService - Error fetching quote by ID:', error);
      throw error;
    }

    console.log('🔍 SupabaseService - Returning quote data:', data);
    return data;
  }

  // Create a new chat session
  static async createChatSession(sessionName?: string): Promise<string | null> {
    const { data, error } = await supabase
      .from('chat_sessions')
      .insert({ session_name: sessionName })
      .select('id')
      .single();

    if (error) {
      console.error('Error creating chat session:', error);
      throw error;
    }

    return data?.id || null;
  }

  // Add a message to a chat session
  static async addChatMessage(
    sessionId: string,
    role: 'user' | 'assistant',
    content: string
  ): Promise<void> {
    const { error } = await supabase
      .from('chat_messages')
      .insert({
        session_id: sessionId,
        role,
        content
      });

    if (error) {
      console.error('Error adding chat message:', error);
      throw error;
    }
  }

  // Get chat messages for a session
  static async getChatMessages(sessionId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('chat_messages')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error fetching chat messages:', error);
      throw error;
    }

    return data || [];
  }

  // Get companies
  static async getCompanies(): Promise<any[]> {
    const { data, error } = await supabase
      .from('companies')
      .select('*')
      .order('name');

    if (error) {
      console.error('Error fetching companies:', error);
      throw error;
    }

    return data || [];
  }

  // Get account executives
  static async getAccountExecutives(): Promise<any[]> {
    const { data, error } = await supabase
      .from('account_executives')
      .select('*')
      .eq('is_active', true)
      .order('name');

    if (error) {
      console.error('Error fetching account executives:', error);
      throw error;
    }

    return data || [];
  }

  static async getValidationCategories(): Promise<ValidationCategoryRow[]> {
    const { data, error } = await supabase
      .from('validation_categories')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching validation categories:', error);
      throw error;
    }

    return data ?? [];
  }

  static async ensureValidationCategoryByKey(
    key: string,
    name: string,
    description?: string | null,
    sortOrder?: number | null
  ): Promise<ValidationCategoryRow> {
    const normalizedKey = key.trim().toLowerCase();

    const { data: existing, error: fetchError } = await supabase
      .from('validation_categories')
      .select('*')
      .eq('key', normalizedKey)
      .limit(1)
      .maybeSingle();

    if (fetchError && fetchError.code !== 'PGRST116') {
      console.error('Error fetching validation category:', fetchError);
      throw fetchError;
    }

    let targetCategory = existing;

    if (!targetCategory) {
      const { data: existingByName, error: fetchByNameError } = await supabase
        .from('validation_categories')
        .select('*')
        .eq('name', name)
        .limit(1)
        .maybeSingle();

      if (fetchByNameError && fetchByNameError.code !== 'PGRST116') {
        console.error('Error fetching validation category by name:', fetchByNameError);
        throw fetchByNameError;
      }

      targetCategory = existingByName ?? undefined;
    }

    if (targetCategory) {
      const requiresUpdate =
        targetCategory.key !== normalizedKey ||
        targetCategory.name !== name ||
        (description ?? null) !== targetCategory.description ||
        (sortOrder ?? targetCategory.sort_order ?? 0) !== (targetCategory.sort_order ?? 0);

      if (requiresUpdate) {
        const { data: updated, error: updateError } = await supabase
          .from('validation_categories')
          .update({
            key: normalizedKey,
            name,
            description: description ?? null,
            sort_order: sortOrder ?? targetCategory.sort_order ?? 0,
            updated_at: new Date().toISOString(),
          })
          .eq('id', targetCategory.id)
          .select('*')
          .single();

        if (updateError) {
          console.error('Error updating validation category:', updateError);
          throw updateError;
        }

        return updated;
      }

      return targetCategory;
    }

    const insertPayload = {
      key: normalizedKey,
      name,
      description: description ?? null,
      sort_order: sortOrder ?? 100,
    };

    const { data: inserted, error: insertError } = await supabase
      .from('validation_categories')
      .insert([insertPayload])
      .select('*')
      .single();

    if (insertError) {
      if (insertError.code === '23505') {
        const { data: existingByName } = await supabase
          .from('validation_categories')
          .select('*')
          .eq('name', name)
          .limit(1)
          .maybeSingle();

        if (existingByName) {
          return existingByName;
        }
      }

      console.error('Error creating validation category:', insertError);
      throw insertError;
    }

    return inserted;
  }

  static async getValidationRuleByName(name: string): Promise<ValidationRuleRow | null> {
    const { data, error } = await supabase
      .from('validation_rules')
      .select('*')
      .eq('name', name)
      .limit(1)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      console.error('Error fetching validation rule by name:', error);
      throw error;
    }

    return data ?? null;
  }

  static async createValidationRule(input: {
    name: string;
    description?: string | null;
    category_id: string;
    rule_type: string;
    rule_config: Record<string, unknown>;
    metadata?: Record<string, unknown>;
    status?: ValidationRuleStatus;
    created_by?: string | null;
    updated_by?: string | null;
  }): Promise<ValidationRuleRow> {
    const payload: ValidationRuleInsert = {
      name: input.name,
      description: input.description ?? null,
      category_id: input.category_id,
      rule_type: input.rule_type,
      rule_config: input.rule_config as Json,
      metadata: (input.metadata ?? {}) as Json,
      status: input.status ?? 'draft',
      is_active: input.status === 'active',
      created_by: input.created_by ?? null,
      updated_by: input.updated_by ?? null,
    };

    const { data, error } = await supabase
      .from('validation_rules')
      .insert([payload])
      .select('*')
      .single();

    if (error) {
      console.error('Error creating validation rule:', error);
      throw error;
    }

    // Clear validation rules cache whenever a new rule is created
    await ValidationService.clearRuleCache();

    return data;
  }

  static async updateValidationRule(
    id: string,
    updates: {
      name?: string;
      description?: string | null;
      category_id?: string;
      rule_type?: string;
      rule_config?: Record<string, unknown>;
      metadata?: Record<string, unknown>;
      status?: ValidationRuleStatus;
      created_by?: string | null;
      updated_by?: string | null;
    }
  ): Promise<ValidationRuleRow> {
    const payload: Partial<ValidationRuleRow> = {};

    if (updates.name !== undefined) {
      payload.name = updates.name;
    }
    if (updates.description !== undefined) {
      payload.description = updates.description;
    }
    if (updates.category_id !== undefined) {
      payload.category_id = updates.category_id;
    }
    if (updates.rule_type !== undefined) {
      payload.rule_type = updates.rule_type;
    }
    if (updates.rule_config !== undefined) {
      payload.rule_config = updates.rule_config as Json;
    }
    if (updates.metadata !== undefined) {
      payload.metadata = updates.metadata as Json;
    }
    if (updates.status !== undefined) {
      payload.status = updates.status;
      payload.is_active = updates.status === 'active';
    }
    if (updates.created_by !== undefined) {
      payload.created_by = updates.created_by;
    }
    if (updates.updated_by !== undefined) {
      payload.updated_by = updates.updated_by;
    }

    payload.updated_at = new Date().toISOString();

    const { data, error } = await supabase
      .from('validation_rules')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      console.error('Error updating validation rule:', error);
      throw error;
    }

    // Clear validation rules cache whenever a rule is updated
    await ValidationService.clearRuleCache();

    return data;
  }

  // Get active validation rules with their categories
  static async getActiveValidationRules(): Promise<any[]> {
    const { data, error } = await supabase
      .from('validation_rules')
      .select(`
        id,
        name,
        description,
        rule_type,
        rule_config,
        metadata,
        status,
        validation_categories (
          id,
          key,
          name,
          description,
          sort_order
        )
      `)
      .eq('status', 'active')
      .order('sort_order', { ascending: true, foreignTable: 'validation_categories' })
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching validation rules:', error);
      throw error;
    }

    return data || [];
  }

  static async deleteValidationRule(id: string): Promise<void> {
    const { error } = await supabase
      .from('validation_rules')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting validation rule:', error);
      throw error;
    }

    // Clear validation rules cache whenever a rule is deleted
    await ValidationService.clearRuleCache();
  }

  static async approveQuoteByDealDesk(quoteId: string): Promise<void> {
    const { error } = await supabase
      .from('quotes')
      .update({
        creation_status: 'approved',
        status: 'auto-accept',
        approved_by_deal_desk: true,
        updated_at: new Date().toISOString()
      })
      .eq('id', quoteId);

    if (error) {
      console.error('Error approving quote by Deal Desk:', error);
      throw error;
    }
  }

  // Update quote status based on validation results
  static async updateQuoteStatus(
    quoteId: string, 
    status: 'auto-accept' | 'flag-review' | 'auto-fail',
    validationsPassed: number,
    totalValidations: number
  ): Promise<{ error: any }> {
    const { error } = await supabase
      .from('quotes')
      .update({
        status,
        validations_passed: validationsPassed,
        total_validations: totalValidations,
        updated_at: new Date().toISOString()
      })
      .eq('id', quoteId);

    if (error) {
      console.error('Error updating quote status:', error);
    }

    return { error };
  }
}
