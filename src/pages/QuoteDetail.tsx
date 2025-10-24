import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import { QuoteInfo } from "@/components/QuoteInfo";
import { ValidationSection } from "@/components/ValidationSection";
import type { QuoteStatus } from "@/components/QuoteCard";

const statusConfig = {
  "auto-accept": {
    icon: CheckCircle2,
    label: "Auto-Accept",
    color: "text-success",
    bgColor: "bg-success/10 border-success/20",
    description: "All validations passed. Quote automatically accepted and converted to order.",
  },
  "auto-fail": {
    icon: XCircle,
    label: "Auto-Fail",
    color: "text-destructive",
    bgColor: "bg-destructive/10 border-destructive/20",
    description: "Critical validation failures detected. Quote submission blocked.",
  },
  "flag-review": {
    icon: AlertCircle,
    label: "Flag for Review",
    color: "text-warning",
    bgColor: "bg-warning/10 border-warning/20",
    description: "Quote requires manual review before processing.",
  },
};

interface Quote {
  id: string;
  accountName: string;
  accountExecutive: string;
  opportunityType: string;
  totalValue: string;
  status: QuoteStatus;
}

const QuoteDetail = ({ quote, onBack }: { quote: Quote; onBack: () => void }) => {
  const config = statusConfig[quote.status];
  const StatusIcon = config.icon;

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <Button variant="ghost" onClick={onBack} className="mb-4">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Dashboard
        </Button>

        <div className={`border-2 rounded-lg p-6 ${config.bgColor}`}>
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <StatusIcon className={`w-8 h-8 ${config.color}`} />
                <h1 className="text-3xl font-bold">{quote.id}</h1>
              </div>
              <p className="text-lg text-muted-foreground mb-4">{config.description}</p>
              <div className="flex gap-2">
                <Badge variant="secondary">{quote.accountName}</Badge>
                <Badge variant="secondary">{quote.opportunityType}</Badge>
                <Badge variant="secondary">{quote.totalValue}</Badge>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <QuoteInfo
            title="Account & Contract"
            items={[
              { label: "Account Name", value: quote.accountName },
              { label: "Account Executive", value: quote.accountExecutive },
              { label: "Segment", value: quote.status === "auto-fail" ? "SMB" : "Enterprise" },
              { label: "Industry", value: quote.status === "flag-review" ? "Financial Services" : "Technology" },
              { label: "Region", value: "North America" },
              { label: "Master Terms", value: quote.status === "auto-fail" ? "Not on file" : "Standard MSA v2.1" },
              { label: "DPA Flag", value: quote.status === "flag-review" ? "Required" : "Not Required" },
              { label: "Data Residency", value: "US East" },
            ]}
          />

          <QuoteInfo
            title="Opportunity Details"
            items={[
              { label: "Type", value: quote.opportunityType },
              { label: "Competitor", value: quote.status === "flag-review" ? "Mimecast" : "Proofpoint" },
              { label: "Close Date", value: "2024-12-15" },
              { label: "Probability", value: "85%" },
              { label: "Promo Eligibility", value: quote.status === "flag-review" ? "Multiple Promos" : "Q4 Enterprise Promo" },
            ]}
          />

          <QuoteInfo
            title="Quote Configuration"
            items={[
              { label: "Term Start", value: "2025-01-01" },
              { label: "Term End", value: quote.status === "flag-review" ? "2029-12-31" : "2027-12-31" },
              { label: "Term Length", value: quote.status === "flag-review" ? "60 months" : "36 months" },
              { label: "Billing Cadence", value: quote.status === "flag-review" ? "Quarterly" : "Annual upfront" },
              { label: "Currency", value: "USD" },
              { label: "Price Book", value: "NA Enterprise 2024" },
              { label: "Channel", value: quote.status === "auto-fail" ? "Distributor" : "Direct" },
            ]}
          />

          <QuoteInfo
            title="Quote Line Items"
            items={[
              { label: "Primary SKU", value: quote.status === "auto-fail" ? "TAP-ENT-5K" : "EML-ENT-PROT-5K" },
              { label: "Product Family", value: quote.status === "auto-fail" ? "Advanced Threat Protection" : "Email Protection" },
              { label: "UOM", value: "Protected Mailboxes" },
              { label: "Quantity", value: quote.status === "flag-review" ? "15,000" : "5,000" },
              { label: "List Price", value: "$50/user/year" },
              { label: "Discount", value: quote.status === "auto-fail" ? "45%" : "30%" },
              { label: "Net Price", value: quote.status === "auto-fail" ? "$27.50/user/year" : "$35/user/year" },
            ]}
          />
        </div>

        <div className="space-y-4">
          <h2 className="text-2xl font-bold">Validation Results</h2>
          
          <ValidationSection
            title="1. Customer & Contract Basics"
            checks={
              quote.status === "auto-fail"
                ? [
                    {
                      name: "Legal entity validation",
                      status: "passed",
                      message: "Legal entity is active and properly configured",
                    },
                    {
                      name: "Regional alignment",
                      status: "passed",
                      message: "Sold-to, Bill-to, Ship-to countries match allowed sales regions",
                    },
                    {
                      name: "Contract status",
                      status: "failed",
                      message: "Master Subscription Agreement not on file. Cannot proceed without signed contract.",
                    },
                  ]
                : [
                    {
                      name: "Legal entity validation",
                      status: "passed",
                      message: "Legal entity is active and properly configured",
                    },
                    {
                      name: "Regional alignment",
                      status: "passed",
                      message: "Sold-to, Bill-to, Ship-to countries match allowed sales regions",
                    },
                    {
                      name: "Contract status",
                      status: "passed",
                      message: "Master Subscription Agreement and DPA are on file",
                    },
                  ]
            }
          />

          <ValidationSection
            title="2. Product/SKU Integrity"
            checks={
              quote.status === "auto-fail"
                ? [
                    {
                      name: "SKU existence",
                      status: "passed",
                      message: "All SKUs found in active price book (NA Enterprise 2024)",
                    },
                    {
                      name: "Prerequisites",
                      status: "failed",
                      message: "TAP (Advanced Threat Protection) requires base Email Protection SKU. Missing prerequisite.",
                    },
                    {
                      name: "Bundle rules",
                      status: "passed",
                      message: "No conflicting bundles or double-billing detected",
                    },
                  ]
                : [
                    {
                      name: "SKU existence",
                      status: "passed",
                      message: "All SKUs found in active price book (NA Enterprise 2024)",
                    },
                    {
                      name: "Prerequisites",
                      status: "passed",
                      message: "No prerequisite SKUs required",
                    },
                    {
                      name: "Bundle rules",
                      status: "passed",
                      message: "No conflicting bundles or double-billing detected",
                    },
                  ]
            }
          />

          <ValidationSection
            title="3. Licensing Metrics & Quantities"
            checks={
              quote.status === "flag-review"
                ? [
                    {
                      name: "Unit of measure",
                      status: "passed",
                      message: "Protected mailboxes UOM is correct for product",
                    },
                    {
                      name: "Quantity alignment",
                      status: "warning",
                      message: "15,000 mailboxes requested with phased ramp schedule over 5 years. Large multi-phase deployment requires review.",
                    },
                    {
                      name: "Threshold enforcement",
                      status: "passed",
                      message: "Quantity meets minimum of 1,000 seats",
                    },
                  ]
                : [
                    {
                      name: "Unit of measure",
                      status: "passed",
                      message: "Protected mailboxes UOM is correct for product",
                    },
                    {
                      name: "Quantity alignment",
                      status: "passed",
                      message: "5,000 mailboxes aligns with 5,200 employee count (96% coverage)",
                    },
                    {
                      name: "Threshold enforcement",
                      status: "passed",
                      message: "Quantity meets minimum of 1,000 seats",
                    },
                  ]
            }
          />

          <ValidationSection
            title="4. Pricing & Discounting"
            checks={
              quote.status === "auto-fail"
                ? [
                    {
                      name: "Price book validation",
                      status: "passed",
                      message: "Using correct price book for region and currency",
                    },
                    {
                      name: "Discount guardrails",
                      status: "failed",
                      message: "45% discount exceeds hard floor of 35% for enterprise segment. Requires VP approval which is missing.",
                    },
                    {
                      name: "Multi-year terms",
                      status: "passed",
                      message: "3-year term pricing follows standard uplift policy",
                    },
                  ]
                : quote.status === "flag-review"
                ? [
                    {
                      name: "Price book validation",
                      status: "passed",
                      message: "Using correct price book for region and currency",
                    },
                    {
                      name: "Discount guardrails",
                      status: "passed",
                      message: "30% discount is within floor of 35% for enterprise segment",
                    },
                    {
                      name: "Multi-year terms",
                      status: "warning",
                      message: "5-year term with complex ramp schedule. Pricing delta from a-la-carte vs. suite exceeds guardrails. Requires finance review.",
                    },
                  ]
                : [
                    {
                      name: "Price book validation",
                      status: "passed",
                      message: "Using correct price book for region and currency",
                    },
                    {
                      name: "Discount guardrails",
                      status: "passed",
                      message: "30% discount is within floor of 35% for enterprise segment",
                    },
                    {
                      name: "Multi-year terms",
                      status: "passed",
                      message: "3-year term pricing follows standard uplift policy",
                    },
                  ]
            }
          />

          <ValidationSection
            title="5. Term, Billing & Revenue Recognition"
            checks={
              quote.status === "flag-review"
                ? [
                    {
                      name: "Subscription term",
                      status: "passed",
                      message: "60-month term matches contract duration",
                    },
                    {
                      name: "Billing cadence",
                      status: "warning",
                      message: "Quarterly billing requested. Non-standard terms require CFO approval for large deals over $100K.",
                    },
                    {
                      name: "RevRec compliance",
                      status: "passed",
                      message: "All items properly tagged for ASC-606 compliance",
                    },
                  ]
                : [
                    {
                      name: "Subscription term",
                      status: "passed",
                      message: "36-month term matches contract duration",
                    },
                    {
                      name: "Billing cadence",
                      status: "passed",
                      message: "Annual upfront billing is allowed for this product",
                    },
                    {
                      name: "RevRec compliance",
                      status: "passed",
                      message: "All items properly tagged for ASC-606 compliance",
                    },
                  ]
            }
          />

          <ValidationSection
            title="6. Taxes, Currency & Locality"
            checks={[
              {
                name: "Currency consistency",
                status: "passed",
                message: "USD currency matches North America region",
              },
              {
                name: "Tax treatment",
                status: "passed",
                message: "Sales tax computed correctly for delivery state",
              },
            ]}
          />

          <ValidationSection
            title="7. Data Privacy, Residency & Compliance"
            checks={
              quote.status === "flag-review"
                ? [
                    {
                      name: "DPA requirement",
                      status: "passed",
                      message: "DPA signed and on file as required for Financial Services industry",
                    },
                    {
                      name: "Data residency",
                      status: "warning",
                      message: "Financial Services customer requesting cross-region data access. Requires compliance team review for regulatory implications.",
                    },
                    {
                      name: "Export controls",
                      status: "passed",
                      message: "No export control issues identified",
                    },
                  ]
                : [
                    {
                      name: "DPA requirement",
                      status: "passed",
                      message: "DPA signed and on file as required for Technology industry",
                    },
                    {
                      name: "Data residency",
                      status: "passed",
                      message: "US East residency selection matches customer requirements",
                    },
                    {
                      name: "Export controls",
                      status: "passed",
                      message: "No export control issues identified",
                    },
                  ]
            }
          />

          <ValidationSection
            title="8. Services, Support & Delivery"
            checks={[
              {
                name: "Support tier",
                status: "passed",
                message: "Premium support tier aligns with enterprise product level",
              },
              {
                name: "Professional services",
                status: "passed",
                message: "SOW #2024-156-PS linked with 80 hours implementation",
              },
              {
                name: "Provisioning metadata",
                status: "passed",
                message: "All required provisioning data provided",
              },
            ]}
          />

          <ValidationSection
            title="9. Renewal/Expansion Specifics"
            checks={[
              {
                name: "Deal type validation",
                status: "passed",
                message: "New business - no renewal or expansion rules apply",
              },
            ]}
          />

          <ValidationSection
            title="10. Approvals & Documentation"
            checks={
              quote.status === "auto-fail"
                ? [
                    {
                      name: "Required approvals",
                      status: "failed",
                      message: "VP approval required for 45% discount but not obtained. Approval threshold crossed without proper sign-off.",
                    },
                    {
                      name: "Documentation",
                      status: "passed",
                      message: "All required attachments present: Term Sheet, SOW",
                    },
                  ]
                : quote.status === "flag-review"
                ? [
                    {
                      name: "Required approvals",
                      status: "warning",
                      message: "Multiple promo codes applied. Requires deal desk review to ensure promo eligibility and no conflicts.",
                    },
                    {
                      name: "Documentation",
                      status: "warning",
                      message: "Complex 5-year deal with multiple addenda. Legal review recommended for non-standard terms.",
                    },
                  ]
                : [
                    {
                      name: "Required approvals",
                      status: "passed",
                      message: "No approval thresholds crossed",
                    },
                    {
                      name: "Documentation",
                      status: "passed",
                      message: "All required attachments present: Term Sheet, SOW, Promo Approval",
                    },
                  ]
            }
          />
        </div>
      </div>
    </div>
  );
};

export default QuoteDetail;
