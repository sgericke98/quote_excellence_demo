'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Check, X, Eye, Calendar, DollarSign, Building2, Package, TrendingUp, Clock, Percent } from 'lucide-react';
import { QuoteDetail } from '@/components/QuoteDetail';
import { SupabaseService } from '@/lib/supabase-service';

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

interface PendingQuotesListProps {
  quotes: PendingQuote[];
  onApprove: (quoteId: string) => void;
  onReject: (quoteId: string) => void;
}

export function PendingQuotesList({ quotes, onApprove, onReject }: PendingQuotesListProps) {
  const [selectedQuote, setSelectedQuote] = useState<PendingQuote | null>(null);
  const [fullQuoteData, setFullQuoteData] = useState<any>(null);
  const [loadingFullQuote, setLoadingFullQuote] = useState(false);

  // Fetch full quote data when a quote is selected
  useEffect(() => {
    if (selectedQuote) {
      const fetchFullQuoteData = async () => {
        try {
          setLoadingFullQuote(true);
          console.log('🔍 PendingQuotesList - Fetching full quote data for:', selectedQuote.id);
          
          const fullData = await SupabaseService.getQuoteById(selectedQuote.id);
          console.log('🔍 PendingQuotesList - Full quote data:', fullData);
          
          setFullQuoteData(fullData);
        } catch (error) {
          console.error('🔍 PendingQuotesList - Error fetching full quote data:', error);
          setFullQuoteData(null);
        } finally {
          setLoadingFullQuote(false);
        }
      };

      fetchFullQuoteData();
    } else {
      setFullQuoteData(null);
    }
  }, [selectedQuote]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const getOpportunityTypeInfo = (type: string) => {
    const lowerType = type.toLowerCase();
    if (lowerType.includes('new')) {
      return { label: 'New Business', variant: 'default' as const };
    } else if (lowerType.includes('upsell')) {
      return { label: 'Upsell', variant: 'secondary' as const };
    } else if (lowerType.includes('renewal')) {
      return { label: 'Renewal', variant: 'outline' as const };
    }
    return { label: type, variant: 'outline' as const };
  };

  const handleViewDetails = (quote: PendingQuote) => {
    setSelectedQuote(quote);
  };

  const handleBackToList = () => {
    setSelectedQuote(null);
  };

  // Convert PendingQuote to Quote format for QuoteDetail component
  const convertToQuoteDetail = (quote: PendingQuote) => {
    return {
      id: quote.id,
      accountName: quote.company_name,
      accountExecutive: quote.account_executive_name ?? 'Not defined',
      opportunityType: quote.opportunity_type,
      totalValue: formatCurrency(quote.total_value),
      status: 'flag-review' as const, // Draft quotes are flagged for review
      creationStatus: 'to_be_reviewed' as const,
      approvedByDealDesk: quote.status === 'approved',
    };
  };

  // If a quote is selected, show the detail view
  if (selectedQuote) {
    if (loadingFullQuote) {
      return (
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading quote details...</p>
          </div>
        </div>
      );
    }

    return (
      <QuoteDetail 
        quote={convertToQuoteDetail(selectedQuote)} 
        fullQuoteData={fullQuoteData}
        onBack={handleBackToList} 
      />
    );
  }

  if (quotes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <div className="text-center max-w-md">
          <div className="w-20 h-20 bg-muted/50 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Building2 className="h-10 w-10 text-muted-foreground/50" />
          </div>
          <h3 className="text-lg font-semibold text-foreground mb-2">No pending quotes</h3>
          <p className="text-sm text-muted-foreground">
            AI-generated quotes will appear here for your review and approval before being sent to Salesforce.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Review Queue</h2>
          <p className="text-sm text-muted-foreground mt-0.5">{quotes.length} {quotes.length === 1 ? 'quote' : 'quotes'} awaiting approval</p>
        </div>
      </div>

      {/* Quotes List */}
      <div className="space-y-3">
        {quotes.map((quote) => {
          const opportunityInfo = getOpportunityTypeInfo(quote.opportunity_type);
          
          return (
            <Card key={quote.id} className="border-border/50 shadow-sm hover:shadow-md transition-all duration-200">
              <CardContent className="p-5">
                {/* Header Section */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-start gap-3 flex-1">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Building2 className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-base font-semibold text-foreground mb-1 truncate">
                        {quote.company_name}
                      </h3>
                      <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1.5 font-medium text-foreground">
                          <DollarSign className="h-3.5 w-3.5" />
                          {formatCurrency(quote.total_value)}
                        </span>
                        <span className="text-muted-foreground">•</span>
                        <span className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDate(quote.close_date)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <Badge variant={opportunityInfo.variant} className="ml-3 flex-shrink-0">
                    {opportunityInfo.label}
                  </Badge>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-4 border-y border-border/50">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Package className="h-3.5 w-3.5" />
                      <span>Product</span>
                    </div>
                    <p className="text-sm font-medium text-foreground truncate">{quote.product_family}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Percent className="h-3.5 w-3.5" />
                      <span>Discount</span>
                    </div>
                    <p className="text-sm font-medium text-foreground">{quote.discount_percentage}%</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <TrendingUp className="h-3.5 w-3.5" />
                      <span>Term</span>
                    </div>
                    <p className="text-sm font-medium text-foreground">{quote.term_length}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Created</span>
                    </div>
                    <p className="text-sm font-medium text-foreground">{formatDate(quote.created_at)}</p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between pt-4">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleViewDetails(quote)}
                    className="text-muted-foreground hover:text-foreground h-9"
                  >
                    <Eye className="h-4 w-4 mr-2" />
                    View details
                  </Button>
                  
                  {quote.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onReject(quote.id)}
                        className="h-9 border-destructive/30 text-destructive hover:bg-destructive/10 hover:border-destructive/50"
                      >
                        <X className="h-4 w-4 mr-1.5" />
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => onApprove(quote.id)}
                        className="h-9 bg-success hover:bg-success/90 text-success-foreground"
                      >
                        <Check className="h-4 w-4 mr-1.5" />
                        Approve & Send
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
