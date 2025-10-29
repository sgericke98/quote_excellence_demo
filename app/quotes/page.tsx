"use client";

import { QuoteDashboard } from "@/components/QuoteDashboard";
import { SupabaseService } from "@/lib/supabase-service";
import { useEffect, useState } from "react";

export default function QuotesPage() {
  const [allQuotes, setAllQuotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        console.log('Fetching quotes from Supabase...');
        
        const quotes = await SupabaseService.getAllQuotes();

        console.log('Quotes fetched:', {
          allQuotes: quotes.length
        });

        setAllQuotes(quotes);
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const handleApproveQuote = async (quoteId: string) => {
    try {
      await SupabaseService.approveQuoteByDealDesk(quoteId);

      setAllQuotes(prevQuotes =>
        prevQuotes.map(quote =>
          quote.id === quoteId
            ? {
                ...quote,
                creationStatus: 'approved',
                status: quote.status === 'auto-accept' ? quote.status : 'auto-accept',
                approvedByDealDesk: true
              }
            : quote
        )
      );
    } catch (error) {
      console.error('Error approving quote:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-4">Loading quotes...</h2>
          <p className="text-muted-foreground">
            Fetching all quotes from database (this may take a moment for large datasets)
          </p>
          <div className="mt-4">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1">
      <QuoteDashboard 
        allQuotes={allQuotes}
        onApproveQuote={handleApproveQuote}
      />
    </div>
  );
}
