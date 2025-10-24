import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle, XCircle, ChevronLeft, ChevronRight } from "lucide-react";
import type { QuoteStatus } from "@/components/QuoteCard";
import { useState, useMemo } from "react";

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

interface QuoteTableProps {
  quotes: Quote[];
  onQuoteClick: (quote: Quote) => void;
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
};

export const QuoteTable = ({ quotes, onQuoteClick }: QuoteTableProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;
  
  const totalPages = Math.ceil(quotes.length / itemsPerPage);
  
  const paginatedQuotes = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return quotes.slice(startIndex, startIndex + itemsPerPage);
  }, [quotes, currentPage, itemsPerPage]);
  
  return (
    <div className="border rounded-lg bg-card">
      <div className="flex items-center justify-between p-4 border-b">
        <p className="text-sm text-muted-foreground">
          Showing {((currentPage - 1) * itemsPerPage) + 1} - {Math.min(currentPage * itemsPerPage, quotes.length)} of {quotes.length} quotes
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            disabled={currentPage === 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm">
            Page {currentPage} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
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
              <th className="px-4 py-3 text-sm font-semibold">Account Name</th>
              <th className="px-4 py-3 text-sm font-semibold">Account Executive</th>
              <th className="px-4 py-3 text-sm font-semibold">Type</th>
              <th className="px-4 py-3 text-sm font-semibold">Total Value</th>
              <th className="px-4 py-3 text-sm font-semibold">Status</th>
              <th className="px-4 py-3 text-sm font-semibold text-center">Validations</th>
            </tr>
          </thead>
          <tbody>
            {paginatedQuotes.map((quote) => {
              const config = statusConfig[quote.status];
              const Icon = config.icon;
              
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
                    <span className={quote.validationsPassed === quote.totalValidations ? "text-success" : "text-muted-foreground"}>
                      {quote.validationsPassed}/{quote.totalValidations}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollArea>
    </div>
  );
};
