import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle, XCircle, ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import type { QuoteStatus } from "@/components/QuoteCard";
import { useState, useMemo, useEffect, type MouseEvent } from "react";
import { ValidationService } from "@/lib/validation-service";
import { SupabaseService } from "@/lib/supabase-service";
import { getCachedData, setCachedData, getQuoteValidationsCacheKey } from "@/lib/cache-utils";

interface Quote {
  id: string;
  accountName: string;
  accountExecutive: string;
  opportunityType: string;
  totalValue: string;
  status: QuoteStatus;
  creationStatus: 'approved' | 'to_be_reviewed' | 'discarded';
  validationsPassed: number;
  totalValidations: number;
  approvedByDealDesk: boolean;
}

interface QuoteTableProps {
  quotes: Quote[];
  onQuoteClick: (quote: Quote) => void;
  sortBy?: string;
  onSort?: (field: string) => void;
  onApproveQuote?: (quoteId: string) => Promise<void> | void;
}

const statusConfig = {
  "auto-accept": {
    icon: CheckCircle2,
    label: "Auto-Accept",
    badgeClass: "bg-success/20 text-success border-success/30",
  },
  "auto-fail": {
    icon: XCircle,
    label: "Auto-Fail",
    badgeClass: "bg-destructive/20 text-destructive border-destructive/30",
  },
  "flag-review": {
    icon: AlertCircle,
    label: "Flag for Review",
    badgeClass: "bg-warning/20 text-warning border-warning/30",
  },
  "draft": {
    icon: AlertCircle,
    label: "Draft",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
  },
};

const creationStatusConfig: Record<Quote['creationStatus'], { label: string; badgeClass: string }> = {
  approved: {
    label: 'Approved',
    badgeClass: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  },
  to_be_reviewed: {
    label: 'To Be Reviewed',
    badgeClass: 'bg-amber-100 text-amber-700 border-amber-200',
  },
  discarded: {
    label: 'Discarded',
    badgeClass: 'bg-rose-100 text-rose-700 border-rose-200',
  }
};

export const QuoteTable = ({ quotes, onQuoteClick, sortBy = "none", onSort, onApproveQuote }: QuoteTableProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [dynamicValidationData, setDynamicValidationData] = useState<Record<string, { status: QuoteStatus; passed: number; total: number }>>({});
  const [isCalculatingValidations, setIsCalculatingValidations] = useState(false);
  const [approvingQuoteId, setApprovingQuoteId] = useState<string | null>(null);

  // Calculate real validation data for all quotes
  useEffect(() => {
    const calculateValidationData = async () => {
      setIsCalculatingValidations(true);
      
      // Check cache first
      const cacheKey = getQuoteValidationsCacheKey(quotes.map(q => q.id));
      const cachedData = getCachedData<Record<string, { status: QuoteStatus; passed: number; total: number }>>(cacheKey);
      
      if (cachedData) {
        setDynamicValidationData(cachedData);
        setIsCalculatingValidations(false);
        return;
      }
      
      const validationData: Record<string, { status: QuoteStatus; passed: number; total: number }> = {};
      
      for (const quote of quotes) {
        try {
          // Get full quote data
          const fullQuoteData = await SupabaseService.getQuoteById(quote.id);
          if (fullQuoteData) {
            // Calculate real validation results
            const validationResults = await ValidationService.generateValidationResults(fullQuoteData);
            const summary = ValidationService.getValidationSummary(validationResults);
            const calculatedStatus = ValidationService.calculateQuoteStatus(validationResults);
            
            validationData[quote.id] = {
              status: calculatedStatus,
              passed: summary.passed,
              total: summary.total
            };
          }
        } catch (error) {
          console.error(`Error calculating validation for quote ${quote.id}:`, error);
          // Fallback to original data
          validationData[quote.id] = {
            status: quote.status,
            passed: quote.validationsPassed,
            total: quote.totalValidations
          };
        }
      }
      
      setDynamicValidationData(validationData);
      
      // Cache the results
      setCachedData(cacheKey, validationData);
      
      setIsCalculatingValidations(false);
    };

    if (quotes.length > 0) {
      calculateValidationData();
    }
  }, [quotes]);


  // Get dynamic validation data for a quote
  const getDynamicValidationData = (quote: Quote) => {
    return dynamicValidationData[quote.id] || {
      status: quote.status,
      passed: quote.validationsPassed,
      total: quote.totalValidations
    };
  };
  const itemsPerPage = 50;
  
  const totalPages = Math.ceil(quotes.length / itemsPerPage);
  
  const paginatedQuotes = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return quotes.slice(startIndex, startIndex + itemsPerPage);
  }, [quotes, currentPage, itemsPerPage]);

  const getSortIcon = (field: string) => {
    if (!onSort) return null;
    
    if (sortBy === `${field}-asc`) {
      return <ArrowUp className="h-4 w-4" />;
    } else if (sortBy === `${field}-desc`) {
      return <ArrowDown className="h-4 w-4" />;
    } else {
      return <ArrowUpDown className="h-4 w-4" />;
    }
  };

  const handleSort = (field: string) => {
    if (!onSort) return;
    
    if (sortBy === `${field}-asc`) {
      onSort(`${field}-desc`);
    } else if (sortBy === `${field}-desc`) {
      onSort("none");
    } else {
      onSort(`${field}-asc`);
    }
  };
  
  const handleApproveClick = async (event: MouseEvent<HTMLButtonElement>, quoteId: string) => {
    event.stopPropagation();

    if (!onApproveQuote) {
      return;
    }

    setApprovingQuoteId(quoteId);

    try {
      await onApproveQuote(quoteId);
    } catch (error) {
      console.error(`Error approving quote ${quoteId}:`, error);
    } finally {
      setApprovingQuoteId(null);
    }
  };
  
  return (
    <>
      {/* Full-page loader for validations */}
      {isCalculatingValidations && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <h2 className="text-2xl font-bold mb-2">Calculating Validations</h2>
            <p className="text-muted-foreground">
              Processing dynamic validation calculations for all quotes...
            </p>
          </div>
        </div>
      )}
      
      <div className="border rounded-lg bg-card">
      <div className="flex items-center justify-between p-4 border-b">
        <p className="text-sm text-muted-foreground">
          Showing {((currentPage - 1) * itemsPerPage) + 1} - {Math.min(currentPage * itemsPerPage, quotes.length)} of {quotes.length} quotes
        </p>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            disabled={currentPage === 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm">
            Page {currentPage} of {totalPages}
          </span>
          <Button
            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <ScrollArea className="h-[500px]">
        <table className="w-full">
          <thead className="sticky top-0 bg-card border-b z-10">
            <tr className="text-left">
              <th className="px-4 py-3 text-sm font-semibold">Quote ID</th>
              <th 
                className={`px-4 py-3 text-sm font-semibold ${onSort ? 'cursor-pointer hover:bg-accent/50 transition-colors' : ''}`}
                onClick={() => onSort && handleSort('accountName')}
              >
                <div className="flex items-center gap-2">
                  Account Name
                  {getSortIcon('accountName')}
                </div>
              </th>
              <th 
                className={`px-4 py-3 text-sm font-semibold ${onSort ? 'cursor-pointer hover:bg-accent/50 transition-colors' : ''}`}
                onClick={() => onSort && handleSort('accountExecutive')}
              >
                <div className="flex items-center gap-2">
                  Account Executive
                  {getSortIcon('accountExecutive')}
                </div>
              </th>
              <th 
                className={`px-4 py-3 text-sm font-semibold ${onSort ? 'cursor-pointer hover:bg-accent/50 transition-colors' : ''}`}
                onClick={() => onSort && handleSort('opportunityType')}
              >
                <div className="flex items-center gap-2">
                  Type
                  {getSortIcon('opportunityType')}
                </div>
              </th>
              <th 
                className={`px-4 py-3 text-sm font-semibold ${onSort ? 'cursor-pointer hover:bg-accent/50 transition-colors' : ''}`}
                onClick={() => onSort && handleSort('totalValue')}
              >
                <div className="flex items-center gap-2">
                  Total Value
                  {getSortIcon('totalValue')}
                </div>
              </th>
              <th 
                className={`px-4 py-3 text-sm font-semibold ${onSort ? 'cursor-pointer hover:bg-accent/50 transition-colors' : ''}`}
                onClick={() => onSort && handleSort('status')}
              >
                <div className="flex items-center gap-2">
                  Status
                  {getSortIcon('status')}
                </div>
              </th>
              <th className="px-4 py-3 text-sm font-semibold text-center">
                Validations
              </th>
              <th 
                className={`px-4 py-3 text-sm font-semibold text-right ${onSort ? 'cursor-pointer hover:bg-accent/50 transition-colors' : ''}`}
                onClick={() => onSort && handleSort('creationStatus')}
              >
                <div className="flex items-center justify-end gap-2">
                  Approved by Deal Desk
                  {getSortIcon('creationStatus')}
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {paginatedQuotes.map((quote) => {
              const dynamicData = getDynamicValidationData(quote);
              const config = statusConfig[dynamicData.status] || {
                icon: AlertCircle,
                label: dynamicData.status || "Unknown",
                badgeClass: "bg-gray-100 text-gray-800 border-gray-200",
              };
              const Icon = config.icon;
              const creationConfig = creationStatusConfig[quote.creationStatus] ?? creationStatusConfig.to_be_reviewed;
              const isApprovedByDealDesk = quote.approvedByDealDesk;
              
              return (
                <tr
                  key={quote.id}
                  onClick={() => onQuoteClick(quote)}
                  className="border-b hover:bg-accent/50 cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3 text-sm font-mono">{quote.id}</td>
                  <td className="px-4 py-3 text-sm font-medium">{quote.accountName}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{quote.accountExecutive}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{quote.opportunityType}</td>
                  <td className="px-4 py-3 text-sm font-semibold">{quote.totalValue}</td>
                  <td className="px-4 py-3">
                    <Badge className={config.badgeClass}>
                      <Icon className="h-3 w-3 mr-1" />
                      {config.label}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-sm text-center">
                    <span className={dynamicData.passed === dynamicData.total ? "text-success" : "text-muted-foreground"}>
                      {dynamicData.passed}/{dynamicData.total}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-right">
                    {isApprovedByDealDesk ? (
                      <Badge className="bg-success/20 text-success border-success/30 inline-flex items-center justify-center gap-1 ml-auto">
                        <CheckCircle2 className="h-3 w-3" />
                        Approved
                      </Badge>
                    ) : onApproveQuote ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8"
                        disabled={approvingQuoteId === quote.id}
                        onClick={(event) => handleApproveClick(event, quote.id)}
                      >
                        {approvingQuoteId === quote.id ? 'Approving...' : 'Approve'}
                      </Button>
                    ) : (
                      <Badge className={`${creationConfig.badgeClass} inline-flex items-center justify-center gap-1 ml-auto`}>
                        {creationConfig.label}
                      </Badge>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollArea>
    </div>
    </>
  );
};
