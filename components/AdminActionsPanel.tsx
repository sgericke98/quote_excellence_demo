import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Database, Mail, Link, FileUp, Trash2 } from "lucide-react";
import { useToast } from "@/lib/use-toast";
import { clearValidationCache } from "@/lib/cache-utils";

export const AdminActionsPanel = () => {
  const { toast } = useToast();

  const handleAction = (action: string) => {
    toast({
      title: "Coming Soon",
      description: `${action} functionality will be implemented soon.`,
    });
  };

  const handleClearCache = () => {
    clearValidationCache();
    toast({
      title: "Cache Cleared",
      description: "Validation cache has been cleared successfully.",
    });
  };

  const actions = [
    {
      title: "Connect to Salesforce",
      description: "Sync quotes and opportunities",
      icon: Database,
      onClick: () => handleAction("Salesforce connection"),
    },
    {
      title: "Connect to Email",
      description: "Setup email notifications",
      icon: Mail,
      onClick: () => handleAction("Email connection"),
    },
    {
      title: "Connect to External Data",
      description: "Integrate external systems",
      icon: Link,
      onClick: () => handleAction("External data connection"),
    },
    {
      title: "Upload Documentation",
      description: "Add reference documents",
      icon: FileUp,
      onClick: () => handleAction("Document upload"),
    },
    {
      title: "Clear Validation Cache",
      description: "Clear cached validation calculations",
      icon: Trash2,
      onClick: handleClearCache,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="mb-4">
        <h3 className="text-lg font-semibold mb-1">Admin Actions</h3>
        <p className="text-sm text-muted-foreground">
          Configure integrations and settings
        </p>
      </div>
      
      {actions.map((action) => {
        const Icon = action.icon;
        return (
          <Card key={action.title} className="p-4 hover:shadow-md transition-shadow">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Icon className="h-5 w-5 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="font-medium mb-1">{action.title}</h4>
                <p className="text-sm text-muted-foreground mb-3">
                  {action.description}
                </p>
                <Button
                  onClick={action.onClick}
                  className="w-full"
                >
                  Configure
                </Button>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
};
