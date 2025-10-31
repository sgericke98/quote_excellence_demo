/**
 * Script to fix the discount validation rule that's incorrectly flagging all quotes
 * Run this with: npx tsx fix-discount-rule.ts
 */

import { SupabaseService } from "./lib/supabase-service";
import { ValidationService } from "./lib/validation-service";

async function fixDiscountRule() {
  console.log("🔍 Searching for discount validation rules...");
  
  try {
    // Get all active validation rules
    const rules = await SupabaseService.getActiveValidationRules();
    
    // Find the problematic discount rule
    const discountRules = rules.filter((rule: any) => {
      const config = rule.rule_config;
      if (!config || typeof config !== "object") return false;
      
      // Check if it's a discount percentage rule
      const fieldPath = (config as any).field_path;
      if (fieldPath === "discount_percentage") {
        return true;
      }
      
      // Check if the rule name contains "profit" or "discount" and "20"
      const name = rule.name?.toLowerCase() || "";
      if ((name.includes("profit") || name.includes("discount")) && name.includes("20")) {
        return true;
      }
      
      return false;
    });
    
    if (discountRules.length === 0) {
      console.log("❌ No discount rules found. Please check the rule name manually.");
      return;
    }
    
    console.log(`\n✅ Found ${discountRules.length} discount rule(s):`);
    discountRules.forEach((rule: any, index: number) => {
      console.log(`\n${index + 1}. ${rule.name}`);
      console.log(`   ID: ${rule.id}`);
      console.log(`   Description: ${rule.description || "N/A"}`);
      console.log(`   Config: ${JSON.stringify(rule.rule_config, null, 2)}`);
    });
    
    // Fix each discount rule
    for (const rule of discountRules) {
      const config = rule.rule_config as any;
      
      // Check if this rule has the problematic configuration
      const thresholds = config.thresholds || [];
      const hasOnlyMinThreshold = thresholds.some((t: any) => 
        t.min !== undefined && t.max === undefined
      );
      
      if (hasOnlyMinThreshold || !thresholds.some((t: any) => t.max !== undefined)) {
        console.log(`\n🔧 Fixing rule: ${rule.name}`);
        
        // Create the correct configuration
        // Threshold 1: Pass values <= 20
        // Threshold 2: Flag values > 20
        const fixedConfig = {
          check: "numeric_thresholds",
          field_path: "discount_percentage",
          thresholds: [
            {
              max: 20,
              inclusive_max: true,
              status: "passed",
              message: "Discount {{value}} is within acceptable limits (≤20%)"
            },
            {
              min: 20,
              inclusive_min: false,
              status: "warning",
              message: "Discount {{value}} exceeds 20% and requires exception review by pricing committee"
            }
          ],
          value_format: "percentage"
        };
        
        // Update the rule
        await SupabaseService.updateValidationRule(rule.id, {
          rule_config: fixedConfig
        });
        
        // Clear cache
        await ValidationService.clearRuleCache();
        
        console.log(`✅ Fixed rule: ${rule.name}`);
        console.log(`   New config: ${JSON.stringify(fixedConfig, null, 2)}`);
      } else {
        console.log(`\n⏭️  Rule "${rule.name}" appears to be correctly configured. Skipping.`);
      }
    }
    
    console.log("\n✨ Done! The discount rule has been fixed.");
    console.log("   Discounts ≤20% will now PASS");
    console.log("   Discounts >20% will be flagged for review");
    
  } catch (error) {
    console.error("❌ Error fixing discount rule:", error);
    throw error;
  }
}

// Run the fix
fixDiscountRule()
  .then(() => {
    console.log("\n🎉 Script completed successfully!");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n💥 Script failed:", error);
    process.exit(1);
  });

