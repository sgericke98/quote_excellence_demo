"use client";

import { useState, useTransition, useEffect, useCallback, useMemo, type ReactNode } from "react";
import {
  Sparkles,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ShieldCheck,
  Search,
  Trash2,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/components/ui/use-toast";
import type { Database } from "@/integrations/supabase/types";
import type { RuleConfig } from "@/lib/validation-service";
import { authorRule, approveRule, deleteRule } from "./actions";
import { SupabaseService } from "@/lib/supabase-service";
import { ValidationService } from "@/lib/validation-service";
import { clearValidationCache } from "@/lib/cache-utils";
import { cn } from "@/lib/utils";

type ValidationRuleStatus = Database["public"]["Enums"]["validation_rule_status"];
type RuleType = RuleConfig["check"];

type Tone = "success" | "warning" | "destructive" | "default";

type GeneratedRule = {
  id: string;
  name: string;
  description: string | null;
  category: string;
  status: ValidationRuleStatus;
  severity?: string;
  metadata: Record<string, unknown> | null;
  config: RuleConfig;
  ruleType: RuleType;
  raw: Record<string, unknown>;
  created: boolean;
};

const statusConfig: Record<ValidationRuleStatus, { label: string; icon: typeof CheckCircle2; badge: string; tone: Tone }> = {
  draft: {
    label: "Draft",
    icon: AlertCircle,
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    tone: "warning",
  },
  active: {
    label: "Active",
    icon: CheckCircle2,
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    tone: "success",
  },
  archived: {
    label: "Archived",
    icon: XCircle,
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    tone: "default",
  },
};

const ruleTypeLabels: Record<RuleType, string> = {
  presence: "Field Presence",
  all_presence: "Combined Presence",
  numeric_min: "Minimum Threshold",
  numeric_thresholds: "Range Thresholds",
  value_match: "Value Match",
  multi_numeric_min: "Multi-field Minimum",
};

const severityStyles: Record<string, string> = {
  critical: "bg-red-100 text-red-800 border-red-200",
  high: "bg-rose-100 text-rose-800 border-rose-200",
  medium: "bg-orange-100 text-orange-800 border-orange-200",
  low: "bg-amber-100 text-amber-800 border-amber-200",
  info: "bg-sky-100 text-sky-800 border-sky-200",
};

const toneStyles: Record<Tone, string> = {
  success: "bg-emerald-50 border border-emerald-100",
  warning: "bg-amber-50 border border-amber-100",
  destructive: "bg-rose-50 border border-rose-100",
  default: "bg-muted/60 border border-muted",
};

const toneBadgeClasses: Record<Tone, string> = {
  success: "bg-emerald-100 text-emerald-800 border-emerald-200",
  warning: "bg-amber-100 text-amber-800 border-amber-200",
  destructive: "bg-rose-100 text-rose-800 border-rose-200",
  default: "bg-muted text-foreground border-muted-foreground/20",
};

function humanizeStatus(status: string) {
  return status
    .replace(/_/g, " ")
    .replace(/^./, (char) => char.toUpperCase());
}

function statusTone(status: string): Tone {
  const normalized = status.toLowerCase();
  if (normalized === "passed") return "success";
  if (normalized === "failed") return "destructive";
  return "warning";
}

function ConfigStat({ label, value, tone = "default" }: { label: string; value: string; tone?: Tone }) {
  return (
    <div className={cn("rounded-lg p-3", toneStyles[tone])}>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}

function FieldChips({ values }: { values: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {values.map((value) => (
        <Badge key={value} variant="secondary" className="bg-primary/10 text-primary border-primary/20">
          {value}
        </Badge>
      ))}
    </div>
  );
}

type ThresholdEntry = {
  min?: number;
  max?: number;
  inclusive_min?: boolean;
  inclusive_max?: boolean;
  status: string;
  message: string;
};

function ThresholdTable({ thresholds }: { thresholds: ThresholdEntry[] }) {
  return (
    <div className="overflow-x-auto rounded-md border bg-card">
      <table className="w-full text-sm">
        <thead className="bg-muted/70">
          <tr className="text-left text-muted-foreground">
            <th className="px-3 py-2 font-medium">Range</th>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 font-medium">Message</th>
          </tr>
        </thead>
        <tbody>
          {thresholds.map((threshold, index) => {
            const minPart =
              threshold.min !== undefined
                ? `${threshold.inclusive_min === false ? ">" : "≥"} ${threshold.min.toLocaleString()}`
                : "Any";
            const maxPart =
              threshold.max !== undefined
                ? `${threshold.inclusive_max === false ? "<" : "≤"} ${threshold.max.toLocaleString()}`
                : "Any";
            const range = minPart === "Any" && maxPart === "Any" ? "All values" : `${minPart} & ${maxPart}`;
            const tone = statusTone(threshold.status);
            return (
              <tr key={index} className="border-t">
                <td className="px-3 py-2 text-foreground">{range}</td>
                <td className="px-3 py-2">
                  <Badge className={cn("border", toneBadgeClasses[tone])}>{humanizeStatus(threshold.status)}</Badge>
                </td>
                <td className="px-3 py-2 text-muted-foreground">{threshold.message}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ConfigDetails({ config }: { config: RuleConfig }) {
  switch (config.check) {
    case "presence": {
      const presence = config;
      return (
        <div className="space-y-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Target fields</p>
            <FieldChips values={presence.field_paths} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigStat
              label="Status when present"
              tone={statusTone(presence.status_if_present)}
              value={humanizeStatus(presence.status_if_present)}
            />
            <ConfigStat
              label="Status when missing"
              tone={statusTone(presence.status_if_missing)}
              value={humanizeStatus(presence.status_if_missing)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigStat label="When present" value={presence.message_if_present} />
            <ConfigStat label="When missing" value={presence.message_if_missing} tone="warning" />
          </div>
        </div>
      );
    }
    case "all_presence": {
      const details = config;
      return (
        <div className="space-y-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Required fields</p>
            <FieldChips values={details.field_paths} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigStat
              label="Status when complete"
              tone={statusTone(details.status_if_all_present)}
              value={humanizeStatus(details.status_if_all_present)}
            />
            <ConfigStat
              label="Status when incomplete"
              tone={statusTone(details.status_if_missing)}
              value={humanizeStatus(details.status_if_missing)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigStat label="Complete message" value={details.message_if_all_present} />
            <ConfigStat label="Incomplete message" value={details.message_if_missing} tone="warning" />
          </div>
        </div>
      );
    }
    case "numeric_min": {
      const numeric = config;
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <ConfigStat label="Field" value={numeric.field_path} />
            <ConfigStat
              label="Minimum"
              value={`${numeric.inclusive === false ? ">" : "≥"} ${numeric.min.toLocaleString()}`}
            />
            <ConfigStat
              label="Status when met"
              tone={statusTone(numeric.status_if_met)}
              value={humanizeStatus(numeric.status_if_met)}
            />
            <ConfigStat
              label="Status when below"
              tone={statusTone(numeric.status_if_below)}
              value={humanizeStatus(numeric.status_if_below)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigStat label="Message (met)" value={numeric.message_if_met} />
            <ConfigStat label="Message (below)" value={numeric.message_if_below} tone="warning" />
          </div>
        </div>
      );
    }
    case "numeric_thresholds": {
      const thresholds = config;
      const thresholdsList = Array.isArray(thresholds.thresholds)
        ? (thresholds.thresholds as ThresholdEntry[])
        : undefined;
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <ConfigStat label="Field" value={thresholds.field_path} />
            {thresholds.value_format && (
              <ConfigStat label="Value format" value={humanizeStatus(thresholds.value_format)} />
            )}
          </div>
          {thresholds.default && (
            <ConfigStat
              label="Default status"
              tone={statusTone(thresholds.default.status)}
              value={`${humanizeStatus(thresholds.default.status)} · ${thresholds.default.message}`}
            />
          )}
          {thresholdsList && thresholdsList.length > 0 ? (
            <ThresholdTable thresholds={thresholdsList} />
          ) : (
            <p className="text-sm text-muted-foreground">No thresholds defined.</p>
          )}
        </div>
      );
    }
    case "value_match": {
      const matches = config;
      return (
        <div className="space-y-4">
          <ConfigStat label="Field" value={matches.field_path} />
          <div className="space-y-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Cases</p>
            <div className="space-y-3">
              {matches.cases.map((caseEntry, index) => (
                <div key={index} className="rounded-lg border bg-card p-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20">
                      Equals: {String(caseEntry.equals)}
                    </Badge>
                    <Badge className={cn("border", toneBadgeClasses[statusTone(caseEntry.status)])}>{
                      humanizeStatus(caseEntry.status)
                    }</Badge>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{caseEntry.message}</p>
                </div>
              ))}
            </div>
          </div>
          {matches.default && (
            <ConfigStat
              label="Default outcome"
              tone={statusTone(matches.default.status)}
              value={matches.default.message}
            />
          )}
        </div>
      );
    }
    case "multi_numeric_min": {
      const multi = config;
      return (
        <div className="space-y-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Fields evaluated</p>
            <FieldChips values={multi.field_paths} />
          </div>
          <div className="flex flex-wrap gap-3">
            <ConfigStat label="Minimum" value={`${multi.inclusive === false ? ">" : "≥"} ${multi.min.toLocaleString()}`} />
            <ConfigStat
              label="Status when met"
              tone={statusTone(multi.status_if_met)}
              value={humanizeStatus(multi.status_if_met)}
            />
            <ConfigStat
              label="Status when below"
              tone={statusTone(multi.status_if_below)}
              value={humanizeStatus(multi.status_if_below)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ConfigStat label="Message (met)" value={multi.message_if_met} />
            <ConfigStat label="Message (below)" value={multi.message_if_below} tone="warning" />
          </div>
        </div>
      );
    }
    default:
      return (
        <pre className="bg-muted rounded-md p-4 text-sm whitespace-pre-wrap break-words border">
          {JSON.stringify(config, null, 2)}
        </pre>
      );
  }
}

function formatLabel(key: string) {
  return key
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (char) => char.toUpperCase());
}

function renderMetadataValue(value: unknown): ReactNode {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className="text-muted-foreground">None</span>;
    }
    return (
      <div className="flex flex-wrap gap-2">
        {value.map((item, index) => (
          <Badge key={index} variant="outline">
            {String(item)}
          </Badge>
        ))}
      </div>
    );
  }

  if (value && typeof value === "object") {
    return (
      <pre className="bg-muted rounded-md p-3 text-xs whitespace-pre-wrap break-words border">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (value === null || value === undefined || value === "") {
    return <span className="text-muted-foreground">Not provided</span>;
  }

  return String(value);
}

function MetadataViewer({ metadata }: { metadata?: Record<string, unknown> | null }) {
  if (!metadata || Object.keys(metadata).length === 0) {
    return <p className="text-sm text-muted-foreground">No additional metadata provided.</p>;
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {Object.entries(metadata).map(([key, value]) => (
        <div key={key} className="rounded-lg border bg-card/60 p-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{formatLabel(key)}</p>
          <div className="mt-2 text-sm text-foreground">{renderMetadataValue(value)}</div>
        </div>
      ))}
    </div>
  );
}

export default function RuleAuthoringPage() {
  const [instruction, setInstruction] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [generatedRules, setGeneratedRules] = useState<GeneratedRule[]>([]);
  const [activeRules, setActiveRules] = useState<GeneratedRule[]>([]);
  const [activeRulesSearchTerm, setActiveRulesSearchTerm] = useState("");
  const [activeRulesLoading, setActiveRulesLoading] = useState(false);
  const [activeRulesError, setActiveRulesError] = useState<string | null>(null);
  const [rulesTab, setRulesTab] = useState<"generated" | "active">("generated");
  const [approvingRuleId, setApprovingRuleId] = useState<string | null>(null);
  const [isApproving, startApprove] = useTransition();
  const [deletingRuleId, setDeletingRuleId] = useState<string | null>(null);
  const [isDeleting, startDelete] = useTransition();
  const { toast } = useToast();

  const filteredActiveRules = useMemo(() => {
    const query = activeRulesSearchTerm.trim().toLowerCase();

    if (!query) {
      return activeRules;
    }

    return activeRules.filter((rule) => {
      const matchesName = rule.name.toLowerCase().includes(query);
      const matchesDescription = rule.description?.toLowerCase().includes(query) ?? false;
      const matchesCategory = rule.category.toLowerCase().includes(query);
      const matchesRuleType = (ruleTypeLabels[rule.ruleType] ?? "").toLowerCase().includes(query);
      const matchesSeverity = rule.severity?.toLowerCase().includes(query) ?? false;
      const matchesMetadata = rule.metadata ? JSON.stringify(rule.metadata).toLowerCase().includes(query) : false;

      return (
        matchesName ||
        matchesDescription ||
        matchesCategory ||
        matchesRuleType ||
        matchesSeverity ||
        matchesMetadata
      );
    });
  }, [activeRules, activeRulesSearchTerm]);

  const fetchActiveRules = useCallback(async () => {
    setActiveRulesLoading(true);
    try {
      const data = await SupabaseService.getActiveValidationRules();

      const mapped = data.reduce<GeneratedRule[]>((acc, rule) => {
        const metadata = (rule.metadata ?? null) as Record<string, unknown> | null;
        const ruleConfig = rule.rule_config as RuleConfig | null;

        if (!ruleConfig || typeof ruleConfig !== "object" || typeof ruleConfig.check !== "string") {
          return acc;
        }

        const severity = typeof metadata?.severity === "string" ? metadata.severity : undefined;
        const rawConfig = rule.rule_config;
        const normalizedRaw =
          rawConfig && typeof rawConfig === "object"
            ? (rawConfig as Record<string, unknown>)
            : {};

        acc.push({
          id: rule.id,
          name: rule.name ?? "Untitled Rule",
          description: rule.description,
          category: rule.validation_categories?.name ?? "Uncategorized",
          status: rule.status as ValidationRuleStatus,
          severity,
          metadata,
          config: ruleConfig,
          ruleType: ruleConfig.check,
          raw: normalizedRaw,
          created: false,
        });

        return acc;
      }, []);

      setActiveRules(mapped);
      setActiveRulesError(null);
    } catch (error) {
      console.error("Error fetching active validation rules:", error);
      setActiveRulesError(error instanceof Error ? error.message : "Failed to load active rules.");
    } finally {
      setActiveRulesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchActiveRules();
  }, [fetchActiveRules]);

  const handleSubmit = async (activate: boolean) => {
    if (!instruction.trim()) {
      toast({
        title: "Instruction required",
        description: "Please enter the policy or rule you want to author.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsLoading(true);
      const result = await authorRule(instruction, activate);
      
      // Clear client-side cache to ensure fresh validation results
      clearValidationCache();
      
      // Clear ValidationService cache on client side if rule was activated
      if (activate && typeof window !== 'undefined') {
        await ValidationService.clearRuleCache();
      }
      
      const metadata = result.rule.metadata as Record<string, unknown> | null;
      const severity = typeof metadata?.severity === "string" ? metadata.severity : undefined;
      const config = result.normalizedConfig as RuleConfig;

      setGeneratedRules((prev) => [
        {
          id: result.rule.id,
          name: result.rule.name,
          description: result.rule.description,
          category: result.category.name,
          status: result.rule.status,
          severity,
          metadata,
          config,
          ruleType: config.check,
          raw: result.raw as Record<string, unknown>,
          created: result.created,
        },
        ...prev,
      ]);

      // Dispatch event to notify quotes page that rules have changed (if activated)
      if (activate && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('validation-rules-changed'));
      }

      toast({
        title: activate ? "Rule activated" : "Rule drafted",
        description: activate
          ? "The rule has been created and activated."
          : "A draft rule has been created. Review and activate when ready.",
      });
      setInstruction("");
    } catch (error) {
      toast({
        title: "Failed to create rule",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleApproveRule = (ruleId: string) => {
    setApprovingRuleId(ruleId);
    startApprove(async () => {
      try {
        const response = await approveRule(ruleId);
        
        // Clear client-side cache to ensure fresh validation results
        clearValidationCache();
        
        // Clear ValidationService cache on client side
        if (typeof window !== 'undefined') {
          await ValidationService.clearRuleCache();
        }
        
        setGeneratedRules((prev) =>
          prev.map((rule) => {
            if (rule.id !== ruleId) return rule;
            const metadata = response.rule.metadata as Record<string, unknown> | null;
            const severity = typeof metadata?.severity === "string" ? metadata.severity : undefined;
            return {
              ...rule,
              status: response.rule.status as ValidationRuleStatus,
              metadata,
              severity,
              created: false,
            };
          })
        );
        await fetchActiveRules();
        
        // Dispatch event to notify quotes page that rules have changed
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('validation-rules-changed'));
        }
        
        toast({
          title: "Rule activated",
          description: "The rule is now live and will be applied during validation.",
        });
      } catch (error) {
        toast({
          title: "Failed to activate rule",
          description: error instanceof Error ? error.message : "Unknown error",
          variant: "destructive",
        });
      } finally {
        setApprovingRuleId(null);
      }
    });
  };

  const handleDeleteRule = (ruleId: string) => {
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(
        "Delete this validation rule? This action cannot be undone."
      );
      if (!confirmed) {
        return;
      }
    }

    setDeletingRuleId(ruleId);
    startDelete(async () => {
      try {
        await deleteRule(ruleId);
        setGeneratedRules((prev) => prev.filter((item) => item.id !== ruleId));
        setActiveRules((prev) => prev.filter((item) => item.id !== ruleId));
        if (typeof window !== "undefined") {
          clearValidationCache();
          // Clear ValidationService cache on client side
          await ValidationService.clearRuleCache();
          // Dispatch event to notify quotes page that rules have changed
          window.dispatchEvent(new CustomEvent('validation-rules-changed'));
        }
        toast({
          title: "Rule deleted",
          description: "The validation rule has been removed.",
        });
        await fetchActiveRules();
      } catch (error) {
        toast({
          title: "Failed to delete rule",
          description: error instanceof Error ? error.message : "Unknown error",
          variant: "destructive",
        });
      } finally {
        setDeletingRuleId(null);
      }
    });
  };

  const renderRuleCard = (rule: GeneratedRule) => {
    const statusMeta = statusConfig[rule.status];
    const StatusIcon = statusMeta.icon;
    const severityBadgeClass = rule.severity
      ? severityStyles[rule.severity.toLowerCase()] ?? "bg-purple-100 text-purple-800 border-purple-200"
      : null;

    return (
      <Card key={rule.id} className="border shadow-sm">
        <CardHeader className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <CardTitle className="text-xl flex items-center gap-2">
                {rule.name}
                <Badge className={cn("border", statusMeta.badge)}>
                  <StatusIcon className="h-3.5 w-3.5 mr-1" />
                  {statusMeta.label}
                </Badge>
                {rule.ruleType && (
                  <Badge variant="outline" className="uppercase text-xs">
                    {ruleTypeLabels[rule.ruleType]}
                  </Badge>
                )}
                {rule.created && (
                  <Badge className="bg-sky-100 text-sky-800 border-sky-200">New</Badge>
                )}
                {!rule.created && rule.status === "draft" && (
                  <Badge variant="outline" className="text-xs">
                    Updated
                  </Badge>
                )}
                {severityBadgeClass && (
                  <Badge className={cn("border", severityBadgeClass)}>Severity: {rule.severity}</Badge>
                )}
              </CardTitle>
              <Badge variant="secondary">Category: {rule.category}</Badge>
            </div>
            {rule.status === "draft" && (
              <Button
                size="sm"
                className="gap-2"
                disabled={isApproving || approvingRuleId === rule.id}
                onClick={() => handleApproveRule(rule.id)}
              >
                {isApproving && approvingRuleId === rule.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Approve & Activate
              </Button>
            )}
            <Button
              variant="destructive"
              size="sm"
              className="gap-2"
              disabled={isDeleting || deletingRuleId === rule.id}
              onClick={() => handleDeleteRule(rule.id)}
            >
              {isDeleting && deletingRuleId === rule.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Delete
            </Button>
          </div>
          {rule.description && (
            <p className="text-sm text-muted-foreground max-w-3xl">{rule.description}</p>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs defaultValue="config">
            <TabsList>
              <TabsTrigger value="config">Summary</TabsTrigger>
              <TabsTrigger value="metadata">Metadata</TabsTrigger>
              <TabsTrigger value="raw">Raw Output</TabsTrigger>
            </TabsList>
            <TabsContent value="config" className="pt-4">
              <ConfigDetails config={rule.config} />
            </TabsContent>
            <TabsContent value="metadata" className="pt-4">
              <MetadataViewer metadata={rule.metadata} />
            </TabsContent>
            <TabsContent value="raw" className="pt-4">
              <ScrollArea className="max-h-80">
                <pre className="bg-muted rounded-md p-4 text-sm whitespace-pre-wrap break-words border">
                  {JSON.stringify(rule.raw, null, 2)}
                </pre>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-5xl mx-auto px-6 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-primary/10 border border-primary/20 rounded-md">
            <Sparkles className="h-6 w-6 text-primary" />
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-bold">Rule Authoring Agent</h1>
            <p className="text-muted-foreground text-sm md:text-base">
              Describe validation policies in natural language and let the agent convert them into structured rules stored in Supabase. Draft rules stay inactive until you decide to activate them.
            </p>
          </div>
        </div>

        <Card className="border-primary/20">
          <CardHeader>
            <CardTitle>Author a new rule</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">Instruction</label>
              <Textarea
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                placeholder="Example: Flag any quote where discount exceeds 35% unless probability is above 75%."
                className="min-h-[160px]"
                disabled={isLoading}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Mention the fields involved, thresholds, and desired outcomes. The agent handles status mapping and messaging automatically.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button onClick={() => handleSubmit(false)} disabled={isLoading} className="gap-2">
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Draft Rule
              </Button>
              <Button variant="secondary" onClick={() => handleSubmit(true)} disabled={isLoading} className="gap-2">
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Draft & Activate
              </Button>
            </div>
          </CardContent>
        </Card>

        <Separator />

        <div className="space-y-4">
          <Tabs
            value={rulesTab}
            onValueChange={(value) => setRulesTab(value as "generated" | "active")}
            className="w-full"
          >
            <TabsList className="w-full sm:w-auto bg-muted/50 p-1">
              <TabsTrigger value="generated" className="flex items-center gap-2">
                AI Generated Rules
                {generatedRules.length > 0 && (
                  <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20">
                    {generatedRules.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="active" className="flex items-center gap-2">
                Active Rules
                {!activeRulesLoading && activeRules.length > 0 && (
                  <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 border-emerald-200">
                    {activeRules.length}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="generated" className="pt-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-semibold">AI Generated Rules</h2>
                {generatedRules.length > 0 && (
                  <Badge variant="outline" className="bg-primary/10 border-primary/30">
                    {generatedRules.length} total
                  </Badge>
                )}
              </div>

              {generatedRules.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="py-10 text-center text-muted-foreground">
                    No generated rules yet. Use the form above to create your first rule.
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-4">
                  {generatedRules.map(renderRuleCard)}
                </div>
              )}
            </TabsContent>

            <TabsContent value="active" className="pt-6 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <h2 className="text-2xl font-semibold">Active Rules</h2>
                  {!activeRulesLoading && activeRules.length > 0 && (
                    <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-200">
                      {activeRules.length} live
                    </Badge>
                  )}
                </div>
                {!activeRulesLoading && activeRules.length > 0 && (
                  <div className="relative w-full sm:w-80">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={activeRulesSearchTerm}
                      onChange={(event) => setActiveRulesSearchTerm(event.target.value)}
                      placeholder="Search active rules..."
                      className="pl-9"
                    />
                  </div>
                )}
              </div>

              {activeRulesLoading ? (
                <Card className="border-dashed">
                  <CardContent className="py-10 text-center text-muted-foreground flex flex-col items-center gap-3">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Loading active rules...</span>
                  </CardContent>
                </Card>
              ) : activeRulesError ? (
                <Card className="border-destructive/40">
                  <CardContent className="py-10 text-center text-destructive">
                    {activeRulesError}
                  </CardContent>
                </Card>
              ) : activeRules.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="py-10 text-center text-muted-foreground">
                    No active rules found. Activate a rule to see it here.
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-4">
                  {activeRulesSearchTerm.trim() && (
                    <p className="text-sm text-muted-foreground">
                      Showing {filteredActiveRules.length} of {activeRules.length} active rules
                    </p>
                  )}

                  {filteredActiveRules.length === 0 ? (
                    <Card className="border-dashed">
                      <CardContent className="py-10 text-center text-muted-foreground space-y-3">
                        <p>No active rules match your search.</p>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveRulesSearchTerm("")}
                          className="gap-2"
                        >
                          Clear search
                        </Button>
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="space-y-4">
                      {filteredActiveRules.map(renderRuleCard)}
                    </div>
                  )}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
