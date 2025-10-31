"use server";

import { revalidatePath } from "next/cache";

import { RuleAuthoringAgent } from "@/lib/rule-authoring-agent";
import { SupabaseService } from "@/lib/supabase-service";
import { ValidationService } from "@/lib/validation-service";

export async function authorRule(instruction: string, activateImmediately: boolean) {
  const result = await RuleAuthoringAgent.createRuleFromText(instruction, {
    activateImmediately,
  });

  // Revalidate paths to ensure fresh data is shown
  revalidatePath("/rule-authoring");
  revalidatePath("/quotes");

  return {
    rule: {
      ...result.rule,
      metadata: result.rule.metadata
        ? JSON.parse(JSON.stringify(result.rule.metadata))
        : null,
    },
    category: result.category,
    created: result.created,
    normalizedConfig: JSON.parse(JSON.stringify(result.normalizedConfig)),
    raw: JSON.parse(JSON.stringify(result.raw)),
  };
}

export async function approveRule(ruleId: string, updatedBy?: string) {
  console.log 
  const updated = await SupabaseService.updateValidationRule(ruleId, {
    status: "active",
    updated_by: updatedBy ?? "RuleAuthoringUI",
  });

  await ValidationService.clearRuleCache();
  
  // Revalidate paths to ensure fresh data is shown
  revalidatePath("/rule-authoring");
  revalidatePath("/quotes");
  revalidatePath("/", "layout"); // Revalidate root layout

  return {
    rule: {
      ...updated,
      metadata: updated.metadata ? JSON.parse(JSON.stringify(updated.metadata)) : null,
    },
  };
}

export async function deleteRule(ruleId: string) {
  await SupabaseService.deleteValidationRule(ruleId);
  await ValidationService.clearRuleCache();
  
  // Revalidate paths to ensure fresh data is shown
  revalidatePath("/rule-authoring");
  revalidatePath("/quotes");
  revalidatePath("/", "layout"); // Revalidate root layout

  // Note: Client-side components will need to refresh their data manually
  // or we can trigger a background revalidation of all quotes
  // For now, the cache is cleared and paths are revalidated
  
  return { 
    success: true,
    message: "Rule deleted. Quotes may need to be refreshed to see updated validation results."
  };
}
