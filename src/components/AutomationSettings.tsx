import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CheckCircle2, XCircle } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

export const AutomationSettings = () => {
  const [autoAccept, setAutoAccept] = useState(false);
  const [autoDecline, setAutoDecline] = useState(false);
  const { toast } = useToast();

  const handleAutoAcceptChange = (checked: boolean) => {
    setAutoAccept(checked);
    toast({
      title: checked ? "Auto-Accept Enabled" : "Auto-Accept Disabled",
      description: checked
        ? "Quotes with auto-accept status will be automatically processed"
        : "Auto-accept quotes will require manual review",
    });
  };

  const handleAutoDeclineChange = (checked: boolean) => {
    setAutoDecline(checked);
    toast({
      title: checked ? "Auto-Decline Enabled" : "Auto-Decline Disabled",
      description: checked
        ? "Quotes with auto-fail status will be automatically declined"
        : "Auto-fail quotes will require manual review",
    });
  };

  return (
    <Card className="p-6">
      <div className="mb-4">
        <h3 className="text-lg font-semibold mb-1">Automation Settings</h3>
        <p className="text-sm text-muted-foreground">
          Configure automatic processing for validated quotes
        </p>
      </div>

      <div className="space-y-6">
        <div className="flex items-center justify-between p-4 bg-success/5 rounded-lg border border-success/20">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-success mt-0.5" />
            <div className="flex-1">
              <Label htmlFor="auto-accept" className="text-base font-medium cursor-pointer">
                Automatically Accept Auto-Accept Quotes
              </Label>
              <p className="text-sm text-muted-foreground mt-1">
                Quotes that pass all validations will be automatically approved and converted to orders
              </p>
            </div>
          </div>
          <Switch
            id="auto-accept"
            checked={autoAccept}
            onCheckedChange={handleAutoAcceptChange}
          />
        </div>

        <div className="flex items-center justify-between p-4 bg-destructive/5 rounded-lg border border-destructive/20">
          <div className="flex items-start gap-3">
            <XCircle className="h-5 w-5 text-destructive mt-0.5" />
            <div className="flex-1">
              <Label htmlFor="auto-decline" className="text-base font-medium cursor-pointer">
                Automatically Decline Auto-Fail Quotes
              </Label>
              <p className="text-sm text-muted-foreground mt-1">
                Quotes that fail critical validations will be automatically declined and rejected
              </p>
            </div>
          </div>
          <Switch
            id="auto-decline"
            checked={autoDecline}
            onCheckedChange={handleAutoDeclineChange}
          />
        </div>
      </div>
    </Card>
  );
};
