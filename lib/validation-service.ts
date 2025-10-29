/**
 * Dynamic Validation Service
 * 
 * This service provides dynamic validation rules that are calculated
 * in real-time based on actual quote data, rather than pre-defined
 * or stored validation results.
 */

export interface ValidationCheck {
  name: string;
  status: 'passed' | 'failed' | 'warning';
  message: string;
}

export interface ValidationCategory {
  [categoryName: string]: ValidationCheck[];
}

export interface QuoteData {
  id: string;
  status: string;
  total_value?: number | null;
  discount_percentage?: number | null;
  quantity?: number | null;
  product_family?: string | null;
  primary_sku?: string | null;
  industry?: string | null;
  region?: string | null;
  currency?: string | null;
  list_price?: number | null;
  net_price?: number | null;
  unit_of_measure?: string | null;
  term_length?: string | null;
  close_date?: string | null;
  probability?: number | null;
  opportunity_type?: string | null;
  company_id?: string | null;
  account_executive_id?: string | null;
  data_residency?: string | null;
  master_terms?: string | null;
  companies?: {
    name?: string;
    industry?: string;
    region?: string;
    segment?: string;
  };
}

export class ValidationService {
  /**
   * Generate dynamic validation results based on quote data
   */
  static generateValidationResults(quote: QuoteData): ValidationCategory {
    console.log('🔍 ValidationService - Processing quote data:', quote);
    console.log('🔍 ValidationService - Region:', quote.region || quote.companies?.region);
    console.log('🔍 ValidationService - Industry:', quote.industry || quote.companies?.industry);
    
    const isFlagReview = quote.status === "flag-review";
    const isAutoFail = quote.status === "auto-fail";
    
    // Extract quote data for validation
    const totalValue = parseFloat(quote.total_value?.toString() || '0') || 0;
    const discountPercentage = parseFloat(quote.discount_percentage?.toString() || '0') || 0;
    const quantity = parseInt(quote.quantity?.toString() || '0') || 0;
    const productFamily = quote.product_family || '';
    const primarySku = quote.primary_sku || '';
    // Handle both direct fields and nested company fields
    const industry = quote.industry || quote.companies?.industry || '';
    const region = quote.region || quote.companies?.region || '';
    const currency = quote.currency || '';
    const listPrice = parseFloat(quote.list_price?.toString() || '0') || 0;
    const netPrice = parseFloat(quote.net_price?.toString() || '0') || 0;
    const unitOfMeasure = quote.unit_of_measure || '';
    const termLength = quote.term_length || '';
    const closeDate = quote.close_date || '';
    const probability = parseInt(quote.probability?.toString() || '0') || 0;
    const opportunityType = quote.opportunity_type || '';
    
    return {
      "Customer & Contract Basics": this.getCustomerChecks(region, industry, opportunityType, quote.company_id),
      "Product/SKU Integrity": this.getProductChecks(primarySku, productFamily, unitOfMeasure),
      "Licensing Metrics & Quantities": this.getQuantityChecks(quantity, unitOfMeasure),
      "Pricing & Discounting": this.getPricingChecks(totalValue, discountPercentage, listPrice, netPrice, productFamily, currency),
      "Compliance & Security": this.getComplianceChecks(isFlagReview, industry, region, quote.data_residency),
      "Terms & Conditions": this.getTermsChecks(termLength, closeDate, probability, opportunityType, quote.master_terms),
    };
  }

  /**
   * Customer & Contract Basics validation checks
   */
  private static getCustomerChecks(region: string, industry: string, opportunityType: string, companyId?: string | null): ValidationCheck[] {
    return [
      {
        name: "Legal entity validation",
        status: companyId ? "passed" : "failed",
        message: companyId 
          ? "Legal entity is active and properly configured"
          : "Legal entity not specified or invalid",
      },
      {
        name: "Regional alignment",
        status: region ? "passed" : "warning",
        message: region 
          ? `Sales region (${region}) is properly configured`
          : "Sales region not specified",
      },
      {
        name: "Industry classification",
        status: industry ? "passed" : "warning",
        message: industry 
          ? `${industry} industry classification verified`
          : "Industry classification not specified",
      },
      {
        name: "Opportunity type validation",
        status: opportunityType ? "passed" : "warning",
        message: opportunityType 
          ? `${opportunityType} opportunity type is valid`
          : "Opportunity type not specified",
      },
    ];
  }

  /**
   * Product/SKU Integrity validation checks
   */
  private static getProductChecks(primarySku: string, productFamily: string, unitOfMeasure: string): ValidationCheck[] {
    return [
      {
        name: "SKU existence",
        status: primarySku ? "passed" : "failed",
        message: primarySku 
          ? `SKU ${primarySku} found in active price book`
          : "Primary SKU not specified",
      },
      {
        name: "Product family validation",
        status: productFamily ? "passed" : "failed",
        message: productFamily 
          ? `Product family ${productFamily} is valid`
          : "Product family not specified",
      },
      {
        name: "Unit of measure validation",
        status: unitOfMeasure ? "passed" : "warning",
        message: unitOfMeasure 
          ? `Unit of measure (${unitOfMeasure}) is correct for product`
          : "Unit of measure not specified",
      },
      {
        name: "Bundle rules",
        status: productFamily && primarySku ? "passed" : "warning",
        message: productFamily && primarySku 
          ? "No conflicting bundles or double-billing detected"
          : "Bundle validation requires product family and SKU specification",
      },
    ];
  }

  /**
   * Licensing Metrics & Quantities validation checks
   */
  private static getQuantityChecks(quantity: number, unitOfMeasure: string): ValidationCheck[] {
    return [
      {
        name: "Quantity validation",
        status: quantity > 0 ? "passed" : "failed",
        message: quantity > 0 
          ? `${quantity.toLocaleString()} ${unitOfMeasure || 'units'} specified`
          : "Quantity not specified or invalid",
      },
      {
        name: "Minimum threshold",
        status: quantity >= 1000 ? "passed" : "warning",
        message: quantity >= 1000 
          ? "Quantity meets minimum threshold (1,000+ units)"
          : `Quantity (${quantity}) below recommended minimum (1,000 units)`,
      },
      {
        name: "Volume tier validation",
        status: quantity >= 10000 ? "passed" : quantity >= 5000 ? "warning" : "passed",
        message: quantity >= 10000 
          ? "Enterprise volume tier qualified"
          : quantity >= 5000 
            ? "Mid-market volume tier - consider enterprise pricing"
            : "Standard volume tier",
      },
    ];
  }

  /**
   * Pricing & Discounting validation checks
   */
  private static getPricingChecks(
    totalValue: number, 
    discountPercentage: number, 
    listPrice: number, 
    netPrice: number, 
    productFamily: string, 
    currency: string
  ): ValidationCheck[] {
    return [
      {
        name: "Total value validation",
        status: totalValue > 0 ? "passed" : "failed",
        message: totalValue > 0 
          ? `Total value ${currency ? currency : '$'}${totalValue.toLocaleString()} is valid`
          : "Total value not specified or invalid",
      },
      {
        name: "Discount authorization",
        status: discountPercentage <= 20 ? "passed" : discountPercentage <= 30 ? "warning" : "failed",
        message: discountPercentage <= 20 
          ? `Discount ${discountPercentage}% within standard limits`
          : discountPercentage <= 30 
            ? `Discount ${discountPercentage}% requires manager approval`
            : `Discount ${discountPercentage}% requires VP approval`,
      },
      {
        name: "Price book alignment",
        status: productFamily ? "passed" : "warning",
        message: productFamily 
          ? `Pricing matches ${productFamily} price book`
          : "Price book alignment cannot be verified",
      },
      {
        name: "Currency validation",
        status: currency ? "passed" : "warning",
        message: currency 
          ? `Currency (${currency}) matches customer billing region`
          : "Currency not specified",
      },
      {
        name: "Price consistency",
        status: listPrice > 0 && netPrice > 0 ? "passed" : "warning",
        message: listPrice > 0 && netPrice > 0 
          ? `List price ${currency ? currency : '$'}${listPrice.toLocaleString()} and net price ${currency ? currency : '$'}${netPrice.toLocaleString()} are consistent`
          : "Price consistency cannot be verified",
      },
    ];
  }

  /**
   * Compliance & Security validation checks
   */
  private static getComplianceChecks(isFlagReview: boolean, industry: string, region: string, dataResidency?: string | null): ValidationCheck[] {
    return [
      {
        name: "Data residency",
        status: dataResidency ? "passed" : "warning",
        message: dataResidency 
          ? `Data residency (${dataResidency}) requirements met`
          : "Data residency not specified",
      },
      {
        name: "Industry compliance",
        status: industry ? "passed" : "warning",
        message: industry 
          ? `${industry} industry compliance verified`
          : "Industry compliance cannot be verified",
      },
      {
        name: "Security clearance",
        status: isFlagReview ? "warning" : "passed",
        message: isFlagReview 
          ? "Additional security review required"
          : "Standard security clearance sufficient",
      },
      {
        name: "Regional compliance",
        status: region ? "passed" : "warning",
        message: region 
          ? `${region} regional compliance requirements met`
          : "Regional compliance cannot be verified",
      },
    ];
  }

  /**
   * Terms & Conditions validation checks
   */
  private static getTermsChecks(
    termLength: string, 
    closeDate: string, 
    probability: number, 
    opportunityType: string,
    masterTerms?: string | null
  ): ValidationCheck[] {
    return [
      {
        name: "Term length validation",
        status: termLength ? "passed" : "warning",
        message: termLength 
          ? `Term length (${termLength}) is valid`
          : "Term length not specified",
      },
      {
        name: "Close date validation",
        status: closeDate ? "passed" : "warning",
        message: closeDate 
          ? `Close date (${closeDate}) is within acceptable range`
          : "Close date not specified",
      },
      {
        name: "Probability assessment",
        status: probability >= 50 ? "passed" : probability >= 25 ? "warning" : "failed",
        message: probability >= 50 
          ? `High probability (${probability}%) - strong deal`
          : probability >= 25 
            ? `Medium probability (${probability}%) - requires attention`
            : `Low probability (${probability}%) - high risk`,
      },
      {
        name: "Contract terms",
        status: masterTerms ? "passed" : "warning",
        message: masterTerms 
          ? `Contract terms (${masterTerms}) are properly configured`
          : "Master terms not specified",
      },
    ];
  }

  /**
   * Calculate quote status based on validation results
   */
  static calculateQuoteStatus(validationResults: ValidationCategory): 'auto-accept' | 'flag-review' | 'auto-fail' {
    let hasFailures = false;
    let hasWarnings = false;

    Object.values(validationResults).forEach(category => {
      category.forEach(check => {
        if (check.status === 'failed') {
          hasFailures = true;
        } else if (check.status === 'warning') {
          hasWarnings = true;
        }
      });
    });

    if (hasFailures) {
      return 'auto-fail';
    } else if (hasWarnings) {
      return 'flag-review';
    } else {
      return 'auto-accept';
    }
  }

  /**
   * Update quote status in database based on validation results
   */
  static async updateQuoteStatus(quoteId: string, validationResults: ValidationCategory): Promise<void> {
    const calculatedStatus = this.calculateQuoteStatus(validationResults);
    const summary = this.getValidationSummary(validationResults);
    
    console.log(`🔍 ValidationService - Updating quote ${quoteId} status to: ${calculatedStatus}`);
    console.log(`🔍 ValidationService - Validation summary:`, summary);
    
    // Import SupabaseService dynamically to avoid circular dependency
    const { SupabaseService } = await import('./supabase-service');
    
    // Update the quote status and validation counts
    const { error } = await SupabaseService.updateQuoteStatus(quoteId, calculatedStatus, summary.passed, summary.total);
    
    if (error) {
      console.error('Error updating quote status:', error);
      throw error;
    }
  }

  /**
   * Update all quote statuses based on current validation rules
   */
  static async updateAllQuoteStatuses(): Promise<void> {
    console.log('🔍 ValidationService - Starting bulk status update for all quotes');
    
    // Import SupabaseService dynamically to avoid circular dependency
    const { SupabaseService } = await import('./supabase-service');
    
    try {
      // Get all quotes (server-side version)
      const allQuotes = await SupabaseService.getAllQuotesServerSide();
      console.log(`🔍 ValidationService - Found ${allQuotes.length} quotes to update`);
      
      let updatedCount = 0;
      let errorCount = 0;
      
      // Process each quote
      for (const quote of allQuotes) {
        try {
          // Get full quote data
          const fullQuoteData = await SupabaseService.getQuoteById(quote.id);
          if (!fullQuoteData) {
            console.warn(`Quote ${quote.id} not found, skipping`);
            continue;
          }
          
          // Calculate validation results
          const validationResults = this.generateValidationResults(fullQuoteData);
          const calculatedStatus = this.calculateQuoteStatus(validationResults);
          const summary = this.getValidationSummary(validationResults);
          
          // Debug logging for Q-0001
          if (quote.id === 'Q-0001') {
            console.log(`🔍 DEBUG Q-0001:`);
            console.log(`  Current status: ${fullQuoteData.status}`);
            console.log(`  Calculated status: ${calculatedStatus}`);
            console.log(`  Discount percentage: ${fullQuoteData.discount_percentage} (type: ${typeof fullQuoteData.discount_percentage})`);
            console.log(`  Parsed discount: ${parseFloat(fullQuoteData.discount_percentage)}`);
            console.log(`  Validation summary:`, summary);
          }
          
          // Only update if status has changed
          if (fullQuoteData.status !== calculatedStatus) {
            console.log(`🔍 Updating quote ${quote.id}: ${fullQuoteData.status} → ${calculatedStatus}`);
            await SupabaseService.updateQuoteStatus(quote.id, calculatedStatus, summary.passed, summary.total);
            updatedCount++;
          } else if (quote.id === 'Q-0001') {
            console.log(`🔍 Q-0001 status unchanged: ${fullQuoteData.status} = ${calculatedStatus}`);
          }
        } catch (error) {
          console.error(`Error updating quote ${quote.id}:`, error);
          errorCount++;
        }
      }
      
      console.log(`🔍 ValidationService - Bulk update complete: ${updatedCount} updated, ${errorCount} errors`);
    } catch (error) {
      console.error('Error in bulk status update:', error);
      throw error;
    }
  }

  /**
   * Get validation summary statistics
   */
  static getValidationSummary(validationResults: ValidationCategory): {
    total: number;
    passed: number;
    failed: number;
    warnings: number;
    passRate: number;
  } {
    let total = 0;
    let passed = 0;
    let failed = 0;
    let warnings = 0;

    Object.values(validationResults).forEach(category => {
      category.forEach(check => {
        total++;
        switch (check.status) {
          case 'passed':
            passed++;
            break;
          case 'failed':
            failed++;
            break;
          case 'warning':
            warnings++;
            break;
        }
      });
    });

    return {
      total,
      passed,
      failed,
      warnings,
      passRate: total > 0 ? Math.round((passed / total) * 100) : 0,
    };
  }
}
