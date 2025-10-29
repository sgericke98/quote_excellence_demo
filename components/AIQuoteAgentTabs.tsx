'use client';

import { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { QuoteAgentInput } from './QuoteAgentInput';
import { PendingQuotesList } from './PendingQuotesList';
import { MessageSquare, ClipboardList } from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

type Quote = Database['public']['Tables']['quotes']['Row'];

interface PendingQuote {
  id: string;
  company_name: string;
  opportunity_type: string;
  total_value: number;
  discount_percentage: number;
  product_family: string;
  term_length: string;
  close_date: string;
  created_at: string;
  status: 'pending' | 'approved' | 'rejected';
  creationStatus: 'approved' | 'to_be_reviewed' | 'discarded';
  account_executive_name?: string | null;
}

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const supabase = createClient<Database>(supabaseUrl, supabaseKey);

export function AIQuoteAgentTabs() {
  const [pendingQuotes, setPendingQuotes] = useState<PendingQuote[]>([]);
  const [activeTab, setActiveTab] = useState('chat');

  // Load pending quotes from Supabase on component mount
  useEffect(() => {
    const fetchPendingQuotes = async () => {
      try {
        const { data, error } = await supabase
          .from('quotes')
        .select(`
          *,
          companies (
            id,
            name
          ),
          account_executives (
            id,
            name
          )
        `)
          .eq('creation_status', 'to_be_reviewed')
          .order('created_at', { ascending: false });

        if (error) {
          console.error('Error fetching pending quotes:', error);
          return;
        }

        // Convert Supabase quotes to PendingQuote format
        const convertedQuotes: PendingQuote[] = (data || []).map((quote: any) => ({
          id: quote.id,
          company_name: quote.companies?.name || 'Unknown Company',
          opportunity_type: quote.opportunity_type || 'New Business',
          total_value: quote.total_value || 0,
          discount_percentage: quote.discount_percentage || 0,
          product_family: quote.product_family || 'Unknown Product',
          term_length: quote.term_length || '12 months',
          close_date: quote.close_date || new Date().toISOString(),
          created_at: quote.created_at || new Date().toISOString(),
          status: 'pending', // All quotes awaiting review
          creationStatus: quote.creation_status || 'to_be_reviewed',
          account_executive_name: quote.account_executives?.name ?? null,
        }));

        setPendingQuotes(convertedQuotes);
      } catch (error) {
        console.error('Error loading pending quotes:', error);
      }
    };

    fetchPendingQuotes();
  }, []);

  const handleQuoteCreated = async (quoteData: any) => {
    // Refresh the pending quotes list from Supabase
    try {
      const { data, error } = await supabase
        .from('quotes')
        .select(`
          *,
          companies (
            id,
            name
          ),
          account_executives (
            id,
            name
          )
        `)
        .eq('creation_status', 'to_be_reviewed')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching updated quotes:', error);
        return;
      }

      // Convert Supabase quotes to PendingQuote format
      const convertedQuotes: PendingQuote[] = (data || []).map((quote: any) => ({
        id: quote.id,
        company_name: quote.companies?.name || 'Unknown Company',
        opportunity_type: quote.opportunity_type || 'New Business',
        total_value: quote.total_value || 0,
        discount_percentage: quote.discount_percentage || 0,
        product_family: quote.product_family || 'Unknown Product',
        term_length: quote.term_length || '12 months',
        close_date: quote.close_date || new Date().toISOString(),
        created_at: quote.created_at || new Date().toISOString(),
        status: 'pending',
        creationStatus: quote.creation_status || 'to_be_reviewed',
        account_executive_name: quote.account_executives?.name ?? null,
      }));

      setPendingQuotes(convertedQuotes);
      
      // Switch to pending quotes tab to show the new quote
      setActiveTab('pending');
    } catch (error) {
      console.error('Error refreshing quotes:', error);
    }
  };

  const handleApproveQuote = async (quoteId: string) => {
    try {
      // Update quote status in Supabase to 'auto-accept' (approved)
      const { error } = await supabase
        .from('quotes')
        .update({ status: 'auto-accept', creation_status: 'approved' })
        .eq('id', quoteId);

      if (error) {
        console.error('Error approving quote:', error);
        return;
      }

      // Remove from pending quotes list
      setPendingQuotes(prev => prev.filter(quote => quote.id !== quoteId));
      
      console.log(`✅ Quote ${quoteId} approved and pushed to Salesforce`);
    } catch (error) {
      console.error('Error approving quote:', error);
    }
  };

  const handleRejectQuote = async (quoteId: string) => {
    try {
      // Update quote status in Supabase to 'auto-fail' (rejected)
      const { error } = await supabase
        .from('quotes')
        .update({ status: 'auto-fail', creation_status: 'discarded' })
        .eq('id', quoteId);

      if (error) {
        console.error('Error rejecting quote:', error);
        return;
      }

      // Remove from pending quotes list
      setPendingQuotes(prev => prev.filter(quote => quote.id !== quoteId));
      
      console.log(`❌ Quote ${quoteId} rejected`);
    } catch (error) {
      console.error('Error rejecting quote:', error);
    }
  };

  const pendingCount = pendingQuotes.filter(q => q.status === 'pending').length;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8">
      {/* Header Section */}
      <div className="mb-8">
        <h1 className="text-3xl font-semibold text-foreground mb-2">Quote Generation Agent</h1>
        <p className="text-muted-foreground">Create and manage quotes using natural language</p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2 h-11 bg-muted/50 p-1">
          <TabsTrigger 
            value="chat" 
            className="flex items-center justify-center gap-2 data-[state=active]:bg-background data-[state=active]:shadow-sm transition-all"
          >
            <MessageSquare className="h-4 w-4" />
            <span className="font-medium">Create Quote</span>
            {pendingCount > 0 && (
              <span className="ml-1 min-w-[20px] h-5 px-1.5 flex items-center justify-center text-xs font-medium bg-primary/10 text-primary rounded-full">
                {pendingCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger 
            value="pending" 
            className="flex items-center justify-center gap-2 data-[state=active]:bg-background data-[state=active]:shadow-sm transition-all"
          >
            <ClipboardList className="h-4 w-4" />
            <span className="font-medium">Review Quotes</span>
            {pendingCount > 0 && (
              <span className="ml-1 min-w-[20px] h-5 px-1.5 flex items-center justify-center text-xs font-medium bg-warning/10 text-warning rounded-full">
                {pendingCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="chat" className="mt-8 focus-visible:outline-none focus-visible:ring-0">
          <QuoteAgentInput onQuoteCreated={handleQuoteCreated} />
        </TabsContent>

        <TabsContent value="pending" className="mt-8 focus-visible:outline-none focus-visible:ring-0">
          <PendingQuotesList
            quotes={pendingQuotes}
            onApprove={handleApproveQuote}
            onReject={handleRejectQuote}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
