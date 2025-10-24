import { useState, useMemo } from "react";
import { QuoteCard } from "@/components/QuoteCard";
import { QuoteTable } from "@/components/QuoteTable";
import { AdminActionsPanel } from "@/components/AdminActionsPanel";
import { QuoteChat } from "@/components/QuoteChat";
import { AutomationSettings } from "@/components/AutomationSettings";
import { Analytics } from "@/components/Analytics";
import type { QuoteStatus } from "@/components/QuoteCard";
import QuoteDetail from "./QuoteDetail";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import proofpointLogo from "@/assets/proofpoint-logo.png";

interface Quote {
  id: string;
  accountName: string;
  accountExecutive: string;
  opportunityType: string;
  totalValue: string;
  status: QuoteStatus;
  validationsPassed: number;
  totalValidations: number;
}

const generateMockQuotes = (): Quote[] => {
  const companies = [
    "Acme Corporation", "TechFlow Industries", "Global Logistics Inc", "SecureBank Corp",
    "Healthcare Solutions LLC", "Manufacturing Pro Ltd", "CloudSync Systems", "DataVault Inc",
    "Quantum Analytics", "SmartGrid Energy", "NexGen Pharma", "AutoDrive Motors",
    "EcoWave Solutions", "FinTech Innovations", "MediaStream Networks", "RetailHub Express",
    "CyberShield Security", "AgriTech Farms", "BioMed Research", "SolarPower Systems",
    "E-Commerce Plus", "TeleHealth Connect", "RoboTech Industries", "FoodChain Logistics",
    "SpaceX Ventures", "OceanBlue Shipping", "SkyHigh Aviation", "MetaVerse Studios",
    "GreenEnergy Corp", "InsureTech Group", "PropTech Realty", "EduLearn Online",
    "GameDev Studios", "FashionForward Retail", "TravelEase Booking", "FitnessPro Gyms"
  ];
  
  const accountExecutives = [
    "Sarah Mitchell", "Michael Chen", "Emily Rodriguez", "James Wilson", "Patricia Johnson",
    "David Martinez", "Jennifer Taylor", "Robert Anderson", "Linda Thompson", "William Garcia",
    "Maria Hernandez", "John Davis", "Elizabeth Moore", "Richard White", "Barbara Harris",
    "Thomas Martin", "Susan Jackson", "Christopher Lee", "Jessica Lopez", "Daniel Clark",
    "Karen Lewis", "Matthew Walker", "Nancy Hall", "Paul Allen", "Lisa Young"
  ];
  
  const opportunityTypes = ["New Business", "Expansion", "Renewal"];
  const statuses: QuoteStatus[] = ["auto-accept", "flag-review", "auto-fail"];
  
  const quotes: Quote[] = [];
  const quotesPerAE = Math.floor(10000 / accountExecutives.length); // ~400 quotes per AE
  
  for (let i = 0; i < 10000; i++) {
    const companyIndex = i % companies.length;
    const companyName = i < companies.length 
      ? companies[companyIndex]
      : `${companies[companyIndex]} ${Math.floor(i / companies.length) + 1}`;
    
    const aeIndex = Math.floor(i / quotesPerAE) % accountExecutives.length;
    const accountExecutive = accountExecutives[aeIndex];
    
    const statusIndex = Math.floor(Math.random() * 3);
    const status = statuses[statusIndex];
    
    let validationsPassed: number;
    if (status === "auto-accept") {
      validationsPassed = 30;
    } else if (status === "flag-review") {
      validationsPassed = 26 + Math.floor(Math.random() * 3); // 26-28
    } else {
      validationsPassed = 20 + Math.floor(Math.random() * 6); // 20-25
    }
    
    const value = Math.floor(Math.random() * 900000) + 50000; // $50k - $950k
    
    quotes.push({
      id: `Q-2024-${String(156 + i).padStart(5, '0')}`,
      accountName: companyName,
      accountExecutive,
      opportunityType: opportunityTypes[i % opportunityTypes.length],
      totalValue: `$${value.toLocaleString()}`,
      status,
      validationsPassed,
      totalValidations: 30,
    });
  }
  
  return quotes;
};

const Index = () => {
  const [selectedQuote, setSelectedQuote] = useState<Quote | null>(null);
  
  // Memoize expensive quote generation
  const allQuotes = useMemo(() => generateMockQuotes(), []);
  const recentQuotes = useMemo(() => allQuotes.slice(0, 15), [allQuotes]);

  if (selectedQuote) {
    return <QuoteDetail quote={selectedQuote} onBack={() => setSelectedQuote(null)} />;
  }

  const autoAcceptCount = allQuotes.filter(q => q.status === "auto-accept").length;
  const autoFailCount = allQuotes.filter(q => q.status === "auto-fail").length;
  const flagReviewCount = allQuotes.filter(q => q.status === "flag-review").length;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <div className="flex items-center gap-4 mb-4">
            <img src={proofpointLogo} alt="Proofpoint" className="h-8" />
          </div>
          <h1 className="text-3xl font-bold mb-2">Quote Validation Agent</h1>
          <p className="text-muted-foreground">
            Automated validation and approval workflow for Salesforce quotes
          </p>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <Tabs defaultValue="quotes" className="w-full">
          <TabsList className="mb-6">
            <TabsTrigger value="quotes">Quotes</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
          </TabsList>

          <TabsContent value="quotes">
            <div className="flex gap-6">
              <div className="flex-1">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="bg-card p-6 rounded-lg border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Auto-Accept (Today)</p>
                <p className="text-3xl font-bold text-success">{autoAcceptCount}</p>
              </div>
              <Badge className="bg-success/20 text-success">
                {Math.round((autoAcceptCount / allQuotes.length) * 100)}%
              </Badge>
            </div>
          </div>
          
          <div className="bg-card p-6 rounded-lg border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Flag for Review (Today)</p>
                <p className="text-3xl font-bold text-warning">{flagReviewCount}</p>
              </div>
              <Badge className="bg-warning/20 text-warning">
                {Math.round((flagReviewCount / allQuotes.length) * 100)}%
              </Badge>
            </div>
          </div>

          <div className="bg-card p-6 rounded-lg border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Auto-Fail (Today)</p>
                <p className="text-3xl font-bold text-destructive">{autoFailCount}</p>
              </div>
              <Badge className="bg-destructive/20 text-destructive">
                {Math.round((autoFailCount / allQuotes.length) * 100)}%
              </Badge>
            </div>
          </div>
        </div>

        <div className="mb-6">
          <h2 className="text-2xl font-bold mb-4">Recent Quotes</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          {recentQuotes.map((quote) => (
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

        <div className="mb-6">
          <h2 className="text-2xl font-bold mb-4">All Quotes ({allQuotes.length})</h2>
        </div>

        <QuoteTable quotes={allQuotes} onQuoteClick={setSelectedQuote} />

        <div className="mt-8">
          <AutomationSettings />
        </div>
              </div>

              <aside className="w-80 shrink-0">
                <AdminActionsPanel />
              </aside>
            </div>
          </TabsContent>

          <TabsContent value="analytics">
            <div className="flex gap-6">
              <div className="flex-1">
                <Analytics quotes={allQuotes} />
              </div>

              <aside className="w-80 shrink-0">
                <QuoteChat quotes={allQuotes} />
              </aside>
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Index;
