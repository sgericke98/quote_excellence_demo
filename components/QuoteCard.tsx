import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import { useState, useEffect } from "react";
import { ValidationService } from "@/lib/validation-service";
import { SupabaseService } from "@/lib/supabase-service";

export type QuoteStatus = "auto-accept" | "auto-fail" | "flag-review" | "draft";

interface QuoteCardProps {
  quoteId: string;
  accountName: string;
  accountExecutive: string;
  opportunityType: string;
  totalValue: string;
  status: QuoteStatus;
  validationsPassed: number;
  totalValidations: number;
  onClick?: () => void;
}

const statusConfig = {
  "auto-accept": {
    icon: CheckCircle2,
    label: "Auto-Accept",
    badgeClass: "bg-success text-success-foreground",
  },
  "auto-fail": {
    icon: XCircle,
    label: "Auto-Fail",
    badgeClass: "bg-destructive text-destructive-foreground",
  },
  "flag-review": {
    icon: AlertCircle,
    label: "Flag for Review",
    badgeClass: "bg-warning text-warning-foreground",
  },
  "draft": {
    icon: AlertCircle,
    label: "Draft",
    badgeClass: "bg-blue-500 text-blue-foreground",
  },
};

export const QuoteCard = ({
  quoteId,
  accountName,
  accountExecutive,
  opportunityType,
  totalValue,
  status,
  validationsPassed,
  totalValidations,
  onClick,
}: QuoteCardProps) => {
  const [dynamicValidationData, setDynamicValidationData] = useState<{
    status: QuoteStatus;
    passed: number;
    total: number;
  }>({
    status: status,
    passed: validationsPassed,
    total: totalValidations
  });

  // Calculate dynamic validation data
  useEffect(() => {
    const calculateDynamicValidation = async () => {
      try {
        // Get full quote data
        const fullQuoteData = await SupabaseService.getQuoteById(quoteId);
        if (fullQuoteData) {
          // Calculate real validation results
          const validationResults = await ValidationService.generateValidationResults(fullQuoteData);
          const summary = ValidationService.getValidationSummary(validationResults);
          const calculatedStatus = ValidationService.calculateQuoteStatus(validationResults);
          
          setDynamicValidationData({
            status: calculatedStatus,
            passed: summary.passed,
            total: summary.total
          });
        }
      } catch (error) {
        console.error(`Error calculating validation for quote ${quoteId}:`, error);
        // Keep original data on error
      }
    };

    calculateDynamicValidation();
  }, [quoteId]);

  const config = statusConfig[dynamicValidationData.status];
  const StatusIcon = config.icon;

  return (
    <Card 
      className="hover:shadow-md transition-shadow cursor-pointer"
      onClick={onClick}
    >
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <CardTitle className="text-lg">{quoteId}</CardTitle>
            <p className="text-sm text-muted-foreground">{accountName}</p>
          </div>
          <Badge className={config.badgeClass}>
            <StatusIcon className="w-3 h-3 mr-1" />
            {config.label}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Account Executive</span>
            <span className="font-medium">{accountExecutive}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Opportunity Type</span>
            <span className="font-medium">{opportunityType}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Total Value</span>
            <span className="font-semibold">{totalValue}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Validations</span>
            <span className="font-medium">
              {dynamicValidationData.passed}/{dynamicValidationData.total} Passed
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
