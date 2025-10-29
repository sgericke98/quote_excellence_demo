"use client";

import { useState, useEffect } from "react";
import { SupabaseService } from "@/lib/supabase-service";
import { QuoteTable } from "@/components/QuoteTable";
import { QuoteCard } from "@/components/QuoteCard";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Filter, Plus } from "lucide-react";

export default function NewQuotesPage() {
  const [quotes, setQuotes] = useState<any[]>([]);
  const [filteredQuotes, setFilteredQuotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedQuote, setSelectedQuote] = useState<any>(null);

  useEffect(() => {
    const fetchQuotes = async () => {
      try {
        // For now, we'll use the same data as the main quotes page
        // Later this can be modified to fetch different/new quotes
        const allQuotes = await SupabaseService.getAllQuotes();
        setQuotes(allQuotes);
        setFilteredQuotes(allQuotes);
      } catch (error) {
        console.error('Error fetching quotes:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchQuotes();
  }, []);

  useEffect(() => {
    if (searchTerm) {
      const filtered = quotes.filter(quote =>
        quote.accountName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        quote.accountExecutive.toLowerCase().includes(searchTerm.toLowerCase()) ||
        quote.opportunityType.toLowerCase().includes(searchTerm.toLowerCase())
      );
      setFilteredQuotes(filtered);
    } else {
      setFilteredQuotes(quotes);
    }
  }, [searchTerm, quotes]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-4">Loading new quotes...</h2>
          <p className="text-muted-foreground">
            Fetching latest quote data
          </p>
        </div>
      </div>
    );
  }

  if (selectedQuote) {
    return (
      <div className="flex-1">
        <div className="mb-6">
          <Button 
            variant="outline" 
            onClick={() => setSelectedQuote(null)}
            className="mb-4"
          >
            ← Back to New Quotes
          </Button>
        </div>
        {/* Quote detail view would go here */}
        <Card>
          <CardHeader>
            <CardTitle>Quote Details</CardTitle>
            <CardDescription>Detailed view for quote: {selectedQuote.accountName}</CardDescription>
          </CardHeader>
          <CardContent>
            <p>Quote details will be implemented here...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6">
      <div className="mb-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold">New Quotes</h1>
            <p className="text-muted-foreground">
              Manage and review new quote submissions
            </p>
          </div>
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            Add New Quote
          </Button>
        </div>

        {/* Search and Filter */}
        <div className="flex gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder="Search quotes by account, executive, or type..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <Button variant="outline" className="gap-2">
            <Filter className="h-4 w-4" />
            Filter
          </Button>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Total New Quotes</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{quotes.length}</div>
              <p className="text-xs text-muted-foreground">
                +12% from last week
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Pending Review</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-warning">
                {quotes.filter(q => q.status === 'pending').length}
              </div>
              <p className="text-xs text-muted-foreground">
                Awaiting validation
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Approved Today</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-success">
                {quotes.filter(q => q.status === 'approved').length}
              </div>
              <p className="text-xs text-muted-foreground">
                Auto-approved
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Rejected Today</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">
                {quotes.filter(q => q.status === 'rejected').length}
              </div>
              <p className="text-xs text-muted-foreground">
                Failed validation
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <Tabs defaultValue="cards" className="w-full">
        <TabsList className="mb-6">
          <TabsTrigger value="cards">Card View</TabsTrigger>
          <TabsTrigger value="table">Table View</TabsTrigger>
        </TabsList>

        <TabsContent value="cards">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredQuotes.map((quote) => (
              <QuoteCard
                key={quote.id}
                quoteId={quote.id}
                accountName={quote.accountName}
                accountExecutive={quote.accountExecutive}
                opportunityType={quote.opportunityType}
                totalValue={quote.totalValue}
                status={quote.status}
                validationsPassed={quote.validationsPassed}
                totalValidations={quote.totalValidations}
                onClick={() => setSelectedQuote(quote)}
              />
            ))}
          </div>
        </TabsContent>

        <TabsContent value="table">
          <QuoteTable quotes={filteredQuotes} onQuoteClick={setSelectedQuote} />
        </TabsContent>
      </Tabs>

      {filteredQuotes.length === 0 && (
        <div className="text-center py-12">
          <p className="text-muted-foreground">
            {searchTerm ? 'No quotes found matching your search.' : 'No new quotes available.'}
          </p>
        </div>
      )}
    </div>
  );
}
