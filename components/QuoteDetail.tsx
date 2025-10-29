"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import { QuoteInfo } from "@/components/QuoteInfo";
import { ValidationSection } from "@/components/ValidationSection";
import { SupabaseService } from "@/lib/supabase-service";
import { ValidationService, ValidationCategory } from "@/lib/validation-service";
import type { QuoteStatus } from "@/components/QuoteCard";

const statusConfig = {
  "auto-accept": {
    icon: CheckCircle2,
    label: "Auto-Accept",
    color: "text-success",
    bgColor: "bg-success/10 border-success/20",
    description: "All validations passed. Quote automatically accepted and converted to order.",
  },
  "auto-fail": {
    icon: XCircle,
    label: "Auto-Fail",
    color: "text-destructive",
    bgColor: "bg-destructive/10 border-destructive/20",
    description: "Critical validation failures detected. Quote submission blocked.",
  },
  "flag-review": {
    icon: AlertCircle,
    label: "Flag for Review",
    color: "text-warning",
    bgColor: "bg-warning/10 border-warning/20",
    description: "Quote requires manual review before processing.",
  },
  "draft": {
    icon: AlertCircle,
    label: "Draft",
    color: "text-blue-600",
    bgColor: "bg-blue-50 border-blue-200",
    description: "Quote is in draft status and requires completion before processing.",
  },
};

interface Quote {
  id: string;
  accountName: string;
  accountExecutive: string;
  opportunityType: string;
  totalValue: string;
  status: QuoteStatus;
  creationStatus: 'approved' | 'to_be_reviewed' | 'discarded';
  validationsPassed?: number;
  totalValidations?: number;
  approvedByDealDesk?: boolean;
}

interface FullQuoteData {
  id: string;
  company_id: string | null;
  account_executive_id: string | null;
  opportunity_type: string;
  total_value: number | null;
  status: string;
  validations_passed: number | null;
  total_validations: number | null;
  segment: string | null;
  industry: string | null;
  region: string | null;
  master_terms: string | null;
  dpa_flag: string | null;
  data_residency: string | null;
  competitor: string | null;
  close_date: string | null;
  probability: number | null;
  promo_eligibility: string | null;
  term_start: string | null;
  term_end: string | null;
  term_length: string | null;
  billing_cadence: string | null;
  currency: string | null;
  price_book: string | null;
  channel: string | null;
  primary_sku: string | null;
  product_family: string | null;
  unit_of_measure: string | null;
  quantity: number | null;
  list_price: number | null;
  discount_percentage: number | null;
  net_price: number | null;
  ai_chain_of_thought: {
    step: number;
    action: string;
    result: string;
    timestamp: string;
  }[] | null;
  creation_status: 'approved' | 'to_be_reviewed' | 'discarded';
  approved_by_deal_desk: boolean | null;
  created_at: string | null;
  updated_at: string | null;
  companies?: { name: string; industry: string; region: string; segment: string } | null;
  account_executives?: { name: string; email: string; region: string } | null;
}

interface QuoteDetailProps {
  quote: Quote;
  fullQuoteData?: FullQuoteData | any; // Allow the actual Supabase response structure
  onBack: () => void;
}

// DEPRECATED: Now using ValidationService.generateValidationResults()
// const generateValidationResults = (quote: Quote | FullQuoteData) => { ... }

export function QuoteDetail({ quote, fullQuoteData, onBack }: QuoteDetailProps) {
  const [validationResults, setValidationResults] = useState<ValidationCategory | null>(null);
  const [loading, setLoading] = useState(true);
  const [fullQuoteDataFallback, setFullQuoteDataFallback] = useState<any>(null);
  const [dynamicStatus, setDynamicStatus] = useState<QuoteStatus>(quote.status);

  const formatCreationStatus = (status: string) =>
    status.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());

  // Debug logging
  console.log('🔍 QuoteDetail - fullQuoteData:', fullQuoteData);
  console.log('🔍 QuoteDetail - companies data:', fullQuoteData?.companies);
  console.log('🔍 QuoteDetail - fullQuoteDataFallback:', fullQuoteDataFallback);

  // Helper function to get the data source (prefer fullQuoteData, fallback to fetched data)
  const getData = () => fullQuoteData || fullQuoteDataFallback;

  const getDealDeskApprovalStatus = (): boolean => {
    const data = getData();

    if (typeof data?.approved_by_deal_desk === "boolean") {
      return data.approved_by_deal_desk;
    }

    if (typeof quote.approvedByDealDesk === "boolean") {
      return quote.approvedByDealDesk;
    }

    return false;
  };

  useEffect(() => {
    // Fetch complete quote data if not available in fullQuoteData
    const fetchFullQuoteData = async () => {
      if (!fullQuoteData && quote.id) {
        try {
          const quoteData = await SupabaseService.getQuoteById(quote.id);
          if (quoteData) {
            setFullQuoteDataFallback(quoteData);
            console.log('🔍 QuoteDetail - Fetched complete quote data:', quoteData);
          }
        } catch (error) {
          console.error('Error fetching quote data:', error);
        }
      }
    };

    fetchFullQuoteData();
  }, [quote.id, fullQuoteData]);

  useEffect(() => {
    // Always calculate validation results dynamically based on current quote data
    const calculateValidationResults = async () => {
      // Use complete data if available, otherwise fall back to basic quote data
      const completeData = getData();
      
      if (!completeData) {
        console.log('🔍 QuoteDetail - Waiting for complete data...');
        setLoading(true);
        return;
      }

      setLoading(true);

      try {
        const quoteDataForValidation = completeData;

        // Generate dynamic validation results using the ValidationService
        const dynamicResults = await ValidationService.generateValidationResults(quoteDataForValidation);

        setValidationResults(dynamicResults);

        // Debug logging for validation counts
        console.log('🔍 QuoteDetail - Validation Summary:', ValidationService.getValidationSummary(dynamicResults));
        console.log('🔍 QuoteDetail - Quote ID:', quote.id);
        console.log('🔍 QuoteDetail - Data source:', completeData ? 'fullQuoteData' : 'quote');

        // Calculate and set the dynamic status
        const calculatedStatus = ValidationService.calculateQuoteStatus(dynamicResults);
        setDynamicStatus(calculatedStatus);

        // Update quote status in database based on validation results
        await ValidationService.updateQuoteStatus(quote.id, dynamicResults);
        console.log('🔍 QuoteDetail - Quote status updated successfully');
      } catch (error) {
        console.error('Error updating quote status:', error);
      } finally {
        setLoading(false);
      }
    };

    calculateValidationResults();
  }, [quote.id, fullQuoteData, fullQuoteDataFallback]);

  // Use dynamic status for the config
  const config = statusConfig[dynamicStatus];
  const StatusIcon = config.icon;
  const dealDeskApproved = getDealDeskApprovalStatus();
  const dealDeskBadgeConfig = dealDeskApproved
    ? {
        label: "Deal Desk Approved",
        icon: CheckCircle2,
        className: "bg-success/20 text-success border-success/30",
      }
    : {
        label: "Pending Deal Desk Approval",
        icon: AlertCircle,
        className: "bg-warning/20 text-warning border-warning/30",
      };
  const DealDeskIcon = dealDeskBadgeConfig.icon;

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <Button onClick={onBack} className="mb-4">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Dashboard
        </Button>

        <div className={`border-2 rounded-lg p-6 ${config.bgColor}`}>
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <StatusIcon className={`w-8 h-8 ${config.color}`} />
                <h1 className="text-3xl font-bold">{quote.id}</h1>
              </div>
              <p className="text-lg text-muted-foreground mb-4">{config.description}</p>
              <div className="flex gap-2">
                <Badge>{quote.accountName}</Badge>
                <Badge>{quote.opportunityType}</Badge>
                <Badge>{quote.totalValue}</Badge>
                <Badge className={`${dealDeskBadgeConfig.className} inline-flex items-center gap-1`}>
                  <DealDeskIcon className="h-3.5 w-3.5" />
                  {dealDeskBadgeConfig.label}
                </Badge>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <QuoteInfo
            title="Account & Contract"
            items={[
              { label: "Account Name", value: quote.accountName },
              { label: "Account Executive", value: quote.accountExecutive },
              { label: "Creation Status", value: formatCreationStatus(getData()?.creation_status || quote.creationStatus || "N/A") },
              { label: "Deal Desk Approval", value: dealDeskApproved ? "Approved" : "Pending Review" },
              { label: "Segment", value: getData()?.companies?.segment || getData()?.segment || "N/A" },
              { label: "Industry", value: getData()?.companies?.industry || getData()?.industry || "N/A" },
              { label: "Region", value: getData()?.companies?.region || getData()?.region || "N/A" },
              { label: "Master Terms", value: getData()?.master_terms || "N/A" },
              { label: "DPA Flag", value: getData()?.dpa_flag || "N/A" },
              { label: "Data Residency", value: getData()?.data_residency || "N/A" },
            ]}
          />

          <QuoteInfo
            title="Opportunity Details"
            items={[
              { label: "Type", value: quote.opportunityType },
              { label: "Competitor", value: getData()?.competitor || "N/A" },
              { label: "Close Date", value: getData()?.close_date || "N/A" },
              { label: "Probability", value: getData()?.probability ? `${getData().probability}%` : "N/A" },
              { label: "Promo Eligibility", value: getData()?.promo_eligibility || "N/A" },
            ]}
          />

          <QuoteInfo
            title="Quote Configuration"
            items={[
              { label: "Term Start", value: getData()?.term_start || "N/A" },
              { label: "Term End", value: getData()?.term_end || "N/A" },
              { label: "Term Length", value: getData()?.term_length || "N/A" },
              { label: "Billing Cadence", value: getData()?.billing_cadence || "N/A" },
              { label: "Currency", value: getData()?.currency || "N/A" },
              { label: "Price Book", value: getData()?.price_book || "N/A" },
              { label: "Channel", value: getData()?.channel || "N/A" },
            ]}
          />

          <QuoteInfo
            title="Quote Line Items"
            items={[
              { label: "Primary SKU", value: getData()?.primary_sku || "N/A" },
              { label: "Product Family", value: getData()?.product_family || "N/A" },
              { label: "UOM", value: getData()?.unit_of_measure || "N/A" },
              { label: "Quantity", value: getData()?.quantity?.toString() || "N/A" },
              { label: "List Price", value: getData()?.list_price ? `$${getData().list_price.toLocaleString()}` : "N/A" },
              { label: "Discount", value: getData()?.discount_percentage ? `${getData().discount_percentage}%` : "N/A" },
              { label: "Net Price", value: getData()?.net_price ? `$${getData().net_price.toLocaleString()}` : "N/A" },
            ]}
          />
        </div>

        <div className="space-y-4">
          {(() => {
            const chain = getData()?.ai_chain_of_thought as FullQuoteData['ai_chain_of_thought'];
            if (!chain || chain.length === 0) {
              return null;
            }

            return (
              <div className="space-y-3">
                <h2 className="text-2xl font-bold">AI Chain of Thought</h2>
                <div className="space-y-2">
                  {chain.map((step, index) => (
                    <div
                      key={`${step.step}-${index}`}
                      className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg"
                    >
                      <div className="flex-shrink-0 w-8 h-8 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-sm font-semibold">
                        {step.step}
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-gray-900">{step.action}</p>
                        <p className="text-sm text-gray-600 mt-1">{step.result}</p>
                        <p className="text-xs text-gray-400 mt-2">
                          {step.timestamp ? new Date(step.timestamp).toLocaleString() : 'Timestamp unavailable'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          <h2 className="text-2xl font-bold">Validation Results</h2>
          
          {loading ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground">Loading validation results...</p>
            </div>
          ) : validationResults ? (
            <>
              {console.log('🔍 QuoteDetail - Rendering validation results:', validationResults)}
              {Object.entries(validationResults).map(([category, checks], index) => (
                <ValidationSection
                  key={category}
                  title={`${index + 1}. ${category}`}
                  checks={checks as any[]}
                />
              ))}
            </>
          ) : (
            <div className="text-center py-8">
              <p className="text-muted-foreground">No validation results available</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
