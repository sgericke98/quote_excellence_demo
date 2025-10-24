import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages, quoteData } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    // Build context-aware system prompt with actual quote data
    let systemPrompt = `You are a helpful AI assistant for a Quote Validation Agent system. You help users understand quotes, validations, and approval workflows. 

You have access to actual quote data from the system and can reference specific quotes when answering questions.

You can answer questions about:
- Quote statuses (auto-accept, flag-review, auto-fail)
- Validation categories and their requirements
- Customer and contract basics
- Product/SKU integrity
- Licensing metrics and quantities
- Pricing and discounting rules
- Term, billing, and revenue recognition
- Data privacy and compliance requirements
- Services, support, and delivery
- Renewal/expansion specifics
- Approvals and documentation

Keep your answers clear, concise, and helpful.`;

    // Add current quote statistics and sample data if available
    if (quoteData) {
      const stats = quoteData.stats;
      const samples = quoteData.samples;
      
      systemPrompt += `\n\nCurrent System Statistics:
- Total Quotes: ${stats.total}
- Auto-Accept: ${stats.autoAccept} (${Math.round((stats.autoAccept / stats.total) * 100)}%)
- Flag for Review: ${stats.flagReview} (${Math.round((stats.flagReview / stats.total) * 100)}%)
- Auto-Fail: ${stats.autoFail} (${Math.round((stats.autoFail / stats.total) * 100)}%)

Top Account Executives by volume:
${Object.entries(stats.byAE || {})
  .sort(([, a], [, b]) => (b as number) - (a as number))
  .slice(0, 5)
  .map(([name, count]) => `- ${name}: ${count} quotes`)
  .join('\n')}

Quotes by Opportunity Type:
${Object.entries(stats.byType || {})
  .map(([type, count]) => `- ${type}: ${count}`)
  .join('\n')}

You have access to sample quotes from the system:

AUTO-FAIL QUOTES (showing ${samples.autoFail?.length || 0} of ${stats.autoFail}):
${samples.autoFail?.slice(0, 10).map((q: any) => 
  `- ${q.id}: ${q.accountName} | AE: ${q.accountExecutive} | Type: ${q.opportunityType} | Value: ${q.totalValue} | Validations: ${q.validationsPassed}/${q.totalValidations}`
).join('\n') || 'None'}

FLAG-REVIEW QUOTES (showing ${samples.flagReview?.length || 0} of ${stats.flagReview}):
${samples.flagReview?.slice(0, 10).map((q: any) => 
  `- ${q.id}: ${q.accountName} | AE: ${q.accountExecutive} | Type: ${q.opportunityType} | Value: ${q.totalValue} | Validations: ${q.validationsPassed}/${q.totalValidations}`
).join('\n') || 'None'}

AUTO-ACCEPT QUOTES (showing ${samples.autoAccept?.length || 0} of ${stats.autoAccept}):
${samples.autoAccept?.slice(0, 10).map((q: any) => 
  `- ${q.id}: ${q.accountName} | AE: ${q.accountExecutive} | Type: ${q.opportunityType} | Value: ${q.totalValue} | Validations: ${q.validationsPassed}/${q.totalValidations}`
).join('\n') || 'None'}

When users ask for specific quotes, reference these actual quotes from the system. You can sort and filter them based on the user's criteria.`;
    }

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limits exceeded, please try again later." }),
          {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Payment required, please add funds to your Lovable AI workspace." }),
          {
            status: 402,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (error) {
    console.error("Quote chat error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
