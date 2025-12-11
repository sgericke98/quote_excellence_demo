import { getAIConfig } from './ai-config';
import { aiLogger } from './ai-logger';

export interface PromptTemplate {
  version: string;
  name: string;
  template: string;
  variables: string[];
  description?: string;
}

export interface PromptContext {
  [key: string]: string | number | boolean | null | undefined;
}

class PromptManager {
  private config = getAIConfig();
  private templates = new Map<string, PromptTemplate>();

  /**
   * Register a prompt template
   */
  registerTemplate(template: PromptTemplate): void {
    const key = `${template.name}:${template.version}`;
    this.templates.set(key, template);
    
    aiLogger.debug('Prompt template registered', {
      correlationId: aiLogger.getCorrelationId(),
      templateName: template.name,
      version: template.version,
    });
  }

  /**
   * Get prompt template
   */
  getTemplate(name: string, version?: string): PromptTemplate | null {
    if (version) {
      const key = `${name}:${version}`;
      return this.templates.get(key) || null;
    }

    // Get latest version
    let latest: PromptTemplate | null = null;
    let latestVersion = '';

    for (const [key, template] of this.templates.entries()) {
      if (template.name === name) {
        if (!latest || template.version > latestVersion) {
          latest = template;
          latestVersion = template.version;
        }
      }
    }

    return latest;
  }

  /**
   * Render prompt template with context
   */
  render(template: PromptTemplate, context: PromptContext): string {
    let rendered = template.template;

    // Replace variables in format {{variable}} or ${variable}
    for (const variable of template.variables) {
      const value = context[variable];
      const stringValue = value !== null && value !== undefined ? String(value) : '';
      
      // Replace {{variable}} format
      rendered = rendered.replace(
        new RegExp(`\\{\\{${variable}\\}\\}`, 'g'),
        stringValue
      );
      
      // Replace ${variable} format
      rendered = rendered.replace(
        new RegExp(`\\$\\{${variable}\\}`, 'g'),
        stringValue
      );
    }

    // Validate all variables were replaced
    const missingVars = template.variables.filter(v => {
      const hasPlaceholder = rendered.includes(`{{${v}}}`) || rendered.includes(`\${${v}}`);
      return hasPlaceholder && context[v] === undefined;
    });

    if (missingVars.length > 0) {
      aiLogger.warn('Missing variables in prompt context', {
        correlationId: aiLogger.getCorrelationId(),
        templateName: template.name,
        missingVariables: missingVars,
      });
    }

    return rendered;
  }

  /**
   * Get and render prompt
   */
  getPrompt(name: string, context: PromptContext, version?: string): string {
    const template = this.getTemplate(name, version);
    
    if (!template) {
      throw new Error(`Prompt template "${name}" not found${version ? ` (version ${version})` : ''}`);
    }

    return this.render(template, context);
  }

  /**
   * List all templates
   */
  listTemplates(): PromptTemplate[] {
    return Array.from(this.templates.values());
  }

  /**
   * Get template versions for a name
   */
  getTemplateVersions(name: string): string[] {
    const versions: string[] = [];
    
    for (const template of this.templates.values()) {
      if (template.name === name && !versions.includes(template.version)) {
        versions.push(template.version);
      }
    }

    return versions.sort();
  }
}

// Singleton instance
export const promptManager = new PromptManager();

// Register default templates
promptManager.registerTemplate({
  version: '1.0',
  name: 'quote_processing_system',
  description: 'System prompt for quote processing agent',
  template: `You are an expert sales quote processing agent. Your task is to extract structured quote information from natural language input.

COMPANY CONTEXT (from MCP Server):
{{companyContext}}

ACCOUNT EXECUTIVE CONTEXT (from MCP Server):
{{accountExecutiveContext}}

PRODUCT CONTEXT (from MCP Server):
{{productContext}}

PRICING INTELLIGENCE:
- When multiple products are requested, include all of them in product_family using " + " (e.g., "Enterprise DLP + Email Protection") and reflect all matching SKUs.
- Use historical data to suggest appropriate discounts
- Consider company segment and deal size for pricing
- Enterprise customers typically get 15-25% discount
- Large deals (>$500k) may qualify for higher discounts
- Renewals typically maintain similar discount levels

QUANTITY AND PRICING RULES (CRITICAL):
- quantity represents the NUMBER OF LICENSES/SEATS/USERS being purchased, NOT the number of products
- When multiple products are bundled, list_price should be the SUM of all product list prices
- Do NOT set quantity to the number of products in the bundle - this is a common error
- If the user does not specify a license/seat count, set quantity to 1 or null
- net_price = list_price * quantity * (1 - discount_percentage/100)
- Example: 3 products at $50k + $75k + $120k = list_price of $245k, quantity of 1

BUDGET CONSTRAINTS:
- If the user specifies a budget, ensure total_value does not exceed it
- When products exceed the budget, adjust quantities or flag the constraint in chain_of_thought
- Budget should inform the final total_value, not be ignored

CONTRACT TERMS:
- Standard term: 12 months
- Enterprise customers often prefer 24-36 month terms
- Billing is typically annual upfront
- Data residency defaults to "US East" unless specified

QUOTE IDENTIFIER:
- The next quote ID has been calculated as {{nextQuoteId}} based on the latest quote in the system.
- Use this exact ID ({{nextQuoteId}}) in the quote_id field.

ACCOUNT TEAM GUIDANCE:
- Match account executives using MCP context; when no match exists, set account_executive_id to null (not an empty string).

Your task:
1. Extract all relevant information from the input
2. Match company names to existing companies using MCP context
3. Calculate pricing based on product family, historical data, and discount guidelines
4. Determine appropriate contract terms based on company segment
5. Provide confidence scores for each field
6. Generate a detailed chain of thought showing your reasoning
7. Use MCP pricing recommendations when available

Always use the exact company IDs from the MCP context when available. If a company is not found, set company_id to null but still extract the company name.`,
  variables: ['companyContext', 'accountExecutiveContext', 'productContext', 'nextQuoteId'],
});

promptManager.registerTemplate({
  version: '1.0',
  name: 'rule_authoring_system',
  description: 'System prompt for rule authoring agent',
  template: `You are a validation rule authoring assistant.
Transform natural language policy statements into structured validation rule configurations.
Allowed rule types: presence, all_presence, numeric_min, numeric_thresholds, value_match, multi_numeric_min.
Each rule must include clear pass/fail/warning messaging and reference data fields available in the quote data model.
Use the existing categories when possible. Categories currently defined:
{{categorySummary}}
For messages include helpful tokens like {{value}}, {{missing}}, or {{threshold}}.
When recommending numeric thresholds include rationale in metadata.rationale.
CRITICAL: For numeric_thresholds rules, you MUST provide complete coverage:
- If flagging values 'above X', you MUST also include a threshold for values <= X that returns 'passed' status
- If flagging values 'below X', you MUST also include a threshold for values >= X that returns 'passed' status
- Example: To flag discounts above 20%, create: [max:20 status:'passed'], [min:20 inclusive_min:false status:'warning']
- NEVER create a threshold with only 'min' and no complementary 'max' threshold - this causes ALL values to be flagged
CRITICAL: For conditional rules that apply ONLY when a quote has MULTIPLE PRODUCTS:
- ANY rule mentioning 'mixed products', 'subscription with non-subscription', 'combined products', 'multiple products', 'product combinations', or similar MUST include metadata.requires_mixed_products: true
- Keywords that indicate this: 'with', 'when combined', 'mixed', 'subscription products with', 'non-subscription products combined with'
- These rules should ONLY apply when product_family contains multiple products separated by '+'
- ALWAYS add: metadata: { requires_mixed_products: true, skip_message: 'Rule applies only to quotes with multiple products' }
- Example: 'Do not allow subscription products with non-subscription products that have > 10% discount' MUST have metadata.requires_mixed_products: true
- Without this flag, the rule will incorrectly apply to ALL quotes, not just mixed-product quotes
- If the user prompt mentions ANY combination of product types (subscription/non-subscription, etc.), you MUST set requires_mixed_products: true
Default status should be 'draft' unless explicitly instructed otherwise.
Only reference fields from this list:
{{availableFields}}
Return data using the provided JSON schema without additional commentary.`,
  variables: ['categorySummary', 'availableFields'],
});

