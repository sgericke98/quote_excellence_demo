"use client";

import { QuoteDetail } from "@/components/QuoteDetail";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { SupabaseService } from "@/lib/supabase-service";
import type { QuoteStatus } from "@/components/QuoteCard";
import type { Database } from "@/integrations/supabase/types";

type Quote = Database['public']['Tables']['quotes']['Row'];

interface QuoteForDisplay {
  id: string;
  accountName: string;
  accountExecutive: string;
  opportunityType: string;
  totalValue: string;
  status: QuoteStatus;
  creationStatus: Database['public']['Enums']['quote_creation_status'];
  validationsPassed?: number;
  totalValidations?: number;
  approvedByDealDesk: boolean;
}

interface PageProps {
  params: {
    id: string;
  };
}

export default function QuoteDetailPage({ params }: PageProps) {
  console.log('🔍 QuoteDetailPage - Component rendered with params:', params);
  
  const router = useRouter();
  const [quote, setQuote] = useState<QuoteForDisplay | null>(null);
  const [fullQuoteData, setFullQuoteData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    console.log('🔍 QuoteDetailPage - useEffect triggered');
    const fetchQuote = async () => {
      try {
        setLoading(true);
        console.log('🔍 QuoteDetailPage - Fetching quote with ID:', params.id);
        
        const quoteData = await SupabaseService.getQuoteById(params.id);
        
        console.log('🔍 QuoteDetailPage - Raw quoteData from database:', quoteData);
        console.log('🔍 QuoteDetailPage - companies data:', (quoteData as any)?.companies);
        
        if (!quoteData) {
          console.log('🔍 QuoteDetailPage - No quote data found');
          setError("Quote not found");
          return;
        }

        // Store the full quote data
        setFullQuoteData(quoteData);

        // Debug logging
        console.log('🔍 QuoteDetailPage - quoteData from database:', quoteData);
        console.log('🔍 QuoteDetailPage - primary_sku:', quoteData.primary_sku);
        console.log('🔍 QuoteDetailPage - product_family:', quoteData.product_family);

        // Convert database quote to display format
        const displayQuote: QuoteForDisplay = {
          id: quoteData.id,
          accountName: (quoteData as any).companies?.name || "Unknown Company",
          accountExecutive: (quoteData as any).account_executives?.name || "Unknown AE",
          opportunityType: quoteData.opportunity_type,
          totalValue: `$${quoteData.total_value?.toLocaleString() || '0'}`,
          status: quoteData.status as QuoteStatus,
          creationStatus: quoteData.creation_status,
          validationsPassed: quoteData.validations_passed || 0,
          totalValidations: quoteData.total_validations || 0,
          approvedByDealDesk: quoteData.approved_by_deal_desk ?? false,
        };

        setQuote(displayQuote);
      } catch (err) {
        console.error('🔍 QuoteDetailPage - Error fetching quote:', err);
        console.error('🔍 QuoteDetailPage - Error details:', err instanceof Error ? err.message : 'Unknown error');
        setError(err instanceof Error ? err.message : 'Failed to fetch quote');
      } finally {
        setLoading(false);
      }
    };

    fetchQuote();
  }, [params.id]);

  const handleBack = () => {
    router.back();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background p-6 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading quote details...</p>
        </div>
      </div>
    );
  }

  if (error || !quote) {
    return (
      <div className="min-h-screen bg-background p-6 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-destructive mb-2">Error</h1>
          <p className="text-muted-foreground mb-4">{error || "Quote not found"}</p>
          <button 
            onClick={handleBack}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  console.log('🔍 QuoteDetailPage - About to render QuoteDetail with:', { quote, fullQuoteData });
  return <QuoteDetail quote={quote} fullQuoteData={fullQuoteData} onBack={handleBack} />;
}