"use client";

import { useState, useMemo, useEffect } from "react";
import { QuoteTable } from "@/components/QuoteTable";
import { AutomationSettings } from "@/components/AutomationSettings";
import type { QuoteStatus } from "@/components/QuoteCard";
import { QuoteDetail } from "./QuoteDetail";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Filter, X } from "lucide-react";
import { ValidationService } from "@/lib/validation-service";
import { SupabaseService } from "@/lib/supabase-service";
import { getCachedData, setCachedData, getStatusCountsCacheKey } from "@/lib/cache-utils";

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

interface QuoteDashboardProps {
  allQuotes: Quote[];
  onApproveQuote?: (quoteId: string) => Promise<void> | void;
}

export function QuoteDashboard({ 
  allQuotes,
  onApproveQuote
}: QuoteDashboardProps) {
  const [selectedQuote, setSelectedQuote] = useState<Quote | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [opportunityTypeFilter, setOpportunityTypeFilter] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<string>("none");
  const [dynamicStatusCounts, setDynamicStatusCounts] = useState({
    autoAccept: 0,
    autoFail: 0,
    flagReview: 0
  });
  const [isCalculatingStatus, setIsCalculatingStatus] = useState(false);

  // Check if everything is still loading
  const isEverythingLoading = isCalculatingStatus;

  // Calculate dynamic status counts
  useEffect(() => {
    const calculateDynamicStatusCounts = async () => {
      setIsCalculatingStatus(true);
      
      // Check cache first
      const cacheKey = getStatusCountsCacheKey(allQuotes.map(q => q.id));
      const cachedData = getCachedData<{ autoAccept: number; autoFail: number; flagReview: number }>(cacheKey);
      
      if (cachedData) {
        setDynamicStatusCounts(cachedData);
        setIsCalculatingStatus(false);
        return;
      }
      
      const counts = {
        autoAccept: 0,
        autoFail: 0,
        flagReview: 0
      };

      // Process quotes in batches to avoid overwhelming the system
      const batchSize = 10;
      for (let i = 0; i < allQuotes.length; i += batchSize) {
        const batch = allQuotes.slice(i, i + batchSize);
        
        await Promise.all(batch.map(async (quote) => {
          try {
            // Get full quote data
            const fullQuoteData = await SupabaseService.getQuoteById(quote.id);
            if (fullQuoteData) {
              // Calculate real validation results
              const validationResults = await ValidationService.generateValidationResults(fullQuoteData);
              const calculatedStatus = ValidationService.calculateQuoteStatus(validationResults);
              
              switch (calculatedStatus) {
                case 'auto-accept':
                  counts.autoAccept++;
                  break;
                case 'auto-fail':
                  counts.autoFail++;
                  break;
                case 'flag-review':
                  counts.flagReview++;
                  break;
              }
            }
          } catch (error) {
            console.error(`Error calculating status for quote ${quote.id}:`, error);
          }
        }));
      }

      setDynamicStatusCounts(counts);
      
      // Cache the results
      setCachedData(cacheKey, counts);
      
      setIsCalculatingStatus(false);
    };

    if (allQuotes.length > 0) {
      calculateDynamicStatusCounts();
    }
  }, [allQuotes]);

  // Get unique opportunity types for filter
  const opportunityTypes = useMemo(() => {
    const types = Array.from(new Set(allQuotes.map(quote => quote.opportunityType)));
    return types.sort();
  }, [allQuotes]);

  // Filter and sort quotes based on search, filters, and sorting
  const filteredQuotes = useMemo(() => {
    let filtered = allQuotes.filter(quote => {
      const matchesSearch = searchTerm === "" || 
        quote.accountName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        quote.accountExecutive.toLowerCase().includes(searchTerm.toLowerCase()) ||
        quote.opportunityType.toLowerCase().includes(searchTerm.toLowerCase()) ||
        quote.totalValue.toLowerCase().includes(searchTerm.toLowerCase()) ||
        quote.creationStatus.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (quote.approvedByDealDesk ? 'approved' : 'not approved').includes(searchTerm.toLowerCase());

      const matchesStatus = statusFilter === "all" || quote.status === statusFilter;
      const matchesOpportunityType = opportunityTypeFilter === "all" || quote.opportunityType === opportunityTypeFilter;

      return matchesSearch && matchesStatus && matchesOpportunityType;
    });

    // Apply sorting
    if (sortBy !== "none") {
      filtered.sort((a, b) => {
        switch (sortBy) {
          case "totalValue-asc":
            return parseFloat(a.totalValue.replace(/[^0-9.-]+/g, "")) - parseFloat(b.totalValue.replace(/[^0-9.-]+/g, ""));
          case "totalValue-desc":
            return parseFloat(b.totalValue.replace(/[^0-9.-]+/g, "")) - parseFloat(a.totalValue.replace(/[^0-9.-]+/g, ""));
          case "accountName-asc":
            return a.accountName.localeCompare(b.accountName);
          case "accountName-desc":
            return b.accountName.localeCompare(a.accountName);
          case "accountExecutive-asc":
            return a.accountExecutive.localeCompare(b.accountExecutive);
          case "accountExecutive-desc":
            return b.accountExecutive.localeCompare(a.accountExecutive);
          case "opportunityType-asc":
            return a.opportunityType.localeCompare(b.opportunityType);
          case "opportunityType-desc":
            return b.opportunityType.localeCompare(a.opportunityType);
          case "status-asc":
            return a.status.localeCompare(b.status);
          case "status-desc":
            return b.status.localeCompare(a.status);
          case "creationStatus-asc":
            return a.creationStatus.localeCompare(b.creationStatus);
          case "creationStatus-desc":
            return b.creationStatus.localeCompare(a.creationStatus);
          default:
            return 0;
        }
      });
    }

    return filtered;
  }, [allQuotes, searchTerm, statusFilter, opportunityTypeFilter, sortBy]);

  const clearFilters = () => {
    setSearchTerm("");
    setStatusFilter("all");
    setOpportunityTypeFilter("all");
    setSortBy("none");
  };


  const hasActiveFilters = searchTerm !== "" || statusFilter !== "all" || opportunityTypeFilter !== "all" || sortBy !== "none";

  if (selectedQuote) {
    return <QuoteDetail quote={selectedQuote} onBack={() => setSelectedQuote(null)} />;
  }

  // Show full-page loader while calculations are in progress
  if (isEverythingLoading) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <h2 className="text-2xl font-bold mb-2">Calculating Validations</h2>
          <p className="text-muted-foreground">
            Processing dynamic validation calculations for all quotes...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1">
      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Search and Filters */}
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row gap-4 mb-4">
            {/* Search Bar */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search quotes by account, executive, type, or value..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            
            {/* Filter Toggle Button */}
            <Button
              variant="outline"
              onClick={() => setShowFilters(!showFilters)}
              className="gap-2"
            >
              <Filter className="h-4 w-4" />
              Filters
              {hasActiveFilters && (
                <Badge variant="secondary" className="ml-1 h-5 w-5 p-0 flex items-center justify-center text-xs">
                  !
                </Badge>
              )}
            </Button>
          </div>

          {/* Filters Panel */}
          {showFilters && (
            <div className="bg-card border rounded-lg p-4 mb-4">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <label className="text-sm font-medium mb-2 block">Status</label>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger>
                      <SelectValue placeholder="All Statuses" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Statuses</SelectItem>
                      <SelectItem value="auto-accept">Auto-Accept</SelectItem>
                      <SelectItem value="auto-fail">Auto-Fail</SelectItem>
                      <SelectItem value="flag-review">Flag for Review</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="flex-1">
                  <label className="text-sm font-medium mb-2 block">Opportunity Type</label>
                  <Select value={opportunityTypeFilter} onValueChange={setOpportunityTypeFilter}>
                    <SelectTrigger>
                      <SelectValue placeholder="All Types" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Types</SelectItem>
                      {opportunityTypes.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>


                <div className="flex items-end">
                  <Button
                    variant="outline"
                    onClick={clearFilters}
                    disabled={!hasActiveFilters}
                    className="gap-2"
                  >
                    <X className="h-4 w-4" />
                    Clear
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Results Summary */}
          {hasActiveFilters && (
            <div className="mb-4">
              <p className="text-sm text-muted-foreground">
                Showing {filteredQuotes.length} of {allQuotes.length} quotes
                {searchTerm && ` matching "${searchTerm}"`}
              </p>
            </div>
          )}
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="bg-card p-6 rounded-lg border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">
                  Auto-Accept
                  {isCalculatingStatus && (
                    <span className="ml-2 inline-block animate-spin rounded-full h-3 w-3 border-b-2 border-blue-600"></span>
                  )}
                </p>
                <p className="text-3xl font-bold text-success">{dynamicStatusCounts.autoAccept}</p>
              </div>
              <Badge className="bg-success/20 text-success">
                {allQuotes.length > 0 ? Math.round((dynamicStatusCounts.autoAccept / allQuotes.length) * 100) : 0}%
              </Badge>
            </div>
          </div>
          
          <div className="bg-card p-6 rounded-lg border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">
                  Flag for Review
                  {isCalculatingStatus && (
                    <span className="ml-2 inline-block animate-spin rounded-full h-3 w-3 border-b-2 border-blue-600"></span>
                  )}
                </p>
                <p className="text-3xl font-bold text-warning">{dynamicStatusCounts.flagReview}</p>
              </div>
              <Badge className="bg-warning/20 text-warning">
                {allQuotes.length > 0 ? Math.round((dynamicStatusCounts.flagReview / allQuotes.length) * 100) : 0}%
              </Badge>
            </div>
          </div>

          <div className="bg-card p-6 rounded-lg border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">
                  Auto-Fail
                  {isCalculatingStatus && (
                    <span className="ml-2 inline-block animate-spin rounded-full h-3 w-3 border-b-2 border-blue-600"></span>
                  )}
                </p>
                <p className="text-3xl font-bold text-destructive">{dynamicStatusCounts.autoFail}</p>
              </div>
              <Badge className="bg-destructive/20 text-destructive">
                {allQuotes.length > 0 ? Math.round((dynamicStatusCounts.autoFail / allQuotes.length) * 100) : 0}%
              </Badge>
            </div>
          </div>
        </div>

        {/* Quotes Table */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold mb-4">
            Quotes ({filteredQuotes.length})
            {hasActiveFilters && (
              <span className="text-lg font-normal text-muted-foreground ml-2">
                of {allQuotes.length} total
              </span>
            )}
          </h2>
        </div>

        <QuoteTable 
          quotes={filteredQuotes} 
          onQuoteClick={setSelectedQuote}
          sortBy={sortBy}
          onSort={setSortBy}
          onApproveQuote={onApproveQuote}
        />

        {filteredQuotes.length === 0 && hasActiveFilters && (
          <div className="text-center py-8">
            <p className="text-muted-foreground">No quotes match your current filters.</p>
            <Button variant="outline" onClick={clearFilters} className="mt-2">
              Clear Filters
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
