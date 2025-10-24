import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, AlertCircle, ChevronDown } from "lucide-react";
import { useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

type ValidationStatus = "passed" | "failed" | "warning";

interface ValidationCheck {
  name: string;
  status: ValidationStatus;
  message: string;
}

interface ValidationSectionProps {
  title: string;
  checks: ValidationCheck[];
}

const statusConfig = {
  passed: {
    icon: CheckCircle2,
    color: "text-success",
    bgColor: "bg-success/10",
  },
  failed: {
    icon: XCircle,
    color: "text-destructive",
    bgColor: "bg-destructive/10",
  },
  warning: {
    icon: AlertCircle,
    color: "text-warning",
    bgColor: "bg-warning/10",
  },
};

export const ValidationSection = ({ title, checks }: ValidationSectionProps) => {
  const [isOpen, setIsOpen] = useState(false);
  
  const passedCount = checks.filter(c => c.status === "passed").length;
  const failedCount = checks.filter(c => c.status === "failed").length;
  const warningCount = checks.filter(c => c.status === "warning").length;

  return (
    <Card>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger className="w-full">
          <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">{title}</CardTitle>
              <div className="flex items-center gap-2">
                {failedCount > 0 && (
                  <Badge variant="destructive" className="bg-destructive/20 text-destructive">
                    {failedCount} Failed
                  </Badge>
                )}
                {warningCount > 0 && (
                  <Badge className="bg-warning/20 text-warning">
                    {warningCount} Warnings
                  </Badge>
                )}
                {failedCount === 0 && warningCount === 0 && (
                  <Badge className="bg-success/20 text-success">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    All Passed
                  </Badge>
                )}
                <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
              </div>
            </div>
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent>
            <div className="space-y-3">
              {checks.map((check, index) => {
                const config = statusConfig[check.status];
                const Icon = config.icon;
                return (
                  <div
                    key={index}
                    className={`flex items-start gap-3 p-3 rounded-lg ${config.bgColor}`}
                  >
                    <Icon className={`w-5 h-5 ${config.color} flex-shrink-0 mt-0.5`} />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm">{check.name}</p>
                      <p className="text-sm text-muted-foreground mt-1">{check.message}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
};
