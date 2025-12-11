"use server";

import { revalidatePath } from "next/cache";

import { RuleAuthoringAgent } from "@/lib/rule-authoring-agent";
import { SupabaseService } from "@/lib/supabase-service";
import { ValidationService } from "@/lib/validation-service";

export async function authorRule(instruction: string, activateImmediately: boolean) {
  const result = await RuleAuthoringAgent.createRuleFromText(instruction, {
    activateImmediately,
  });

  // If rule was activated immediately, update all quote statuses to reflect the new rule
  if (activateImmediately) {
    await ValidationService.updateAllQuoteStatuses();
  }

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
  const updated = await SupabaseService.updateValidationRule(ruleId, {
    status: "active",
    updated_by: updatedBy ?? "RuleAuthoringUI",
  });

  await ValidationService.clearRuleCache();
  
  // Update all quote statuses to reflect the newly activated rule
  await ValidationService.updateAllQuoteStatuses();
  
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
  
  // Update all quote statuses to reflect the deleted rule
  await ValidationService.updateAllQuoteStatuses();
  
  // Revalidate paths to ensure fresh data is shown
  revalidatePath("/rule-authoring");
  revalidatePath("/quotes");
  revalidatePath("/", "layout"); // Revalidate root layout
  
  return { 
    success: true,
    message: "Rule deleted and quote validations updated."
  };
}
