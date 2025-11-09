import { getAIConfig } from './ai-config';
import { aiLogger, TokenUsage } from './ai-logger';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const supabase = createClient<Database>(supabaseUrl, supabaseKey);

export interface UsageMetrics {
  userId?: string;
  organizationId?: string;
  operationType: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCost: number;
  timestamp: Date;
}

export interface CostSummary {
  daily: number;
  monthly: number;
  total: number;
  byModel: Record<string, number>;
  byOperation: Record<string, number>;
}

class AIMetrics {
  private config = getAIConfig();

  /**
   * Record usage metrics
   */
  async recordUsage(metrics: UsageMetrics): Promise<void> {
    if (!this.config.enableTokenTracking) {
      return;
    }

    try {
      // Store in database if table exists
      const { error } = await supabase
        .from('ai_usage_metrics')
        .insert({
          user_id: metrics.userId || null,
          organization_id: metrics.organizationId || null,
          operation_type: metrics.operationType,
          model: metrics.model,
          input_tokens: metrics.inputTokens,
          output_tokens: metrics.outputTokens,
          total_tokens: metrics.totalTokens,
          estimated_cost: metrics.estimatedCost,
          created_at: metrics.timestamp.toISOString(),
        });

      if (error) {
        // Table might not exist yet, log but don't fail
        aiLogger.debug('Could not store metrics in database (table may not exist)', {
          correlationId: aiLogger.getCorrelationId(),
          error: error.message,
        });
      }

      // Log metrics
      aiLogger.info('Token usage recorded', {
        correlationId: aiLogger.getCorrelationId(),
        operationType: metrics.operationType,
        model: metrics.model,
        totalTokens: metrics.totalTokens,
        estimatedCost: metrics.estimatedCost,
      });

      // Check cost limits
      await this.checkCostLimits(metrics);
    } catch (error) {
      aiLogger.error('Failed to record usage metrics', error as Error, {
        correlationId: aiLogger.getCorrelationId(),
      });
    }
  }

  /**
   * Check if cost limits are exceeded
   */
  private async checkCostLimits(metrics: UsageMetrics): Promise<void> {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const thisMonth = new Date();
      thisMonth.setDate(1);
      thisMonth.setHours(0, 0, 0, 0);

      // Get daily cost
      const { data: dailyData } = await supabase
        .from('ai_usage_metrics')
        .select('estimated_cost')
        .gte('created_at', today.toISOString());

      const dailyCost = (dailyData || []).reduce((sum, m) => sum + (m.estimated_cost || 0), 0);

      // Get monthly cost
      const { data: monthlyData } = await supabase
        .from('ai_usage_metrics')
        .select('estimated_cost')
        .gte('created_at', thisMonth.toISOString());

      const monthlyCost = (monthlyData || []).reduce((sum, m) => sum + (m.estimated_cost || 0), 0);

      // Check daily limit
      if (dailyCost >= this.config.dailyCostLimit) {
        aiLogger.warn('Daily cost limit reached', {
          correlationId: aiLogger.getCorrelationId(),
          dailyCost,
          limit: this.config.dailyCostLimit,
        });
      } else if (dailyCost >= this.config.dailyCostLimit * this.config.costAlertThreshold) {
        aiLogger.warn('Daily cost limit warning', {
          correlationId: aiLogger.getCorrelationId(),
          dailyCost,
          limit: this.config.dailyCostLimit,
          threshold: this.config.costAlertThreshold,
        });
      }

      // Check monthly limit
      if (monthlyCost >= this.config.monthlyCostLimit) {
        aiLogger.warn('Monthly cost limit reached', {
          correlationId: aiLogger.getCorrelationId(),
          monthlyCost,
          limit: this.config.monthlyCostLimit,
        });
      } else if (monthlyCost >= this.config.monthlyCostLimit * this.config.costAlertThreshold) {
        aiLogger.warn('Monthly cost limit warning', {
          correlationId: aiLogger.getCorrelationId(),
          monthlyCost,
          limit: this.config.monthlyCostLimit,
          threshold: this.config.costAlertThreshold,
        });
      }
    } catch (error) {
      // Silently fail - metrics checking shouldn't break the main flow
      aiLogger.debug('Could not check cost limits', {
        correlationId: aiLogger.getCorrelationId(),
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Get cost summary
   */
  async getCostSummary(userId?: string, organizationId?: string): Promise<CostSummary> {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const thisMonth = new Date();
      thisMonth.setDate(1);
      thisMonth.setHours(0, 0, 0, 0);

      let query = supabase
        .from('ai_usage_metrics')
        .select('estimated_cost, model, operation_type, created_at');

      if (userId) {
        query = query.eq('user_id', userId);
      }
      if (organizationId) {
        query = query.eq('organization_id', organizationId);
      }

      const { data, error } = await query;

      if (error) {
        throw error;
      }

      const metrics = data || [];
      const daily = metrics
        .filter(m => new Date(m.created_at) >= today)
        .reduce((sum, m) => sum + (m.estimated_cost || 0), 0);
      
      const monthly = metrics
        .filter(m => new Date(m.created_at) >= thisMonth)
        .reduce((sum, m) => sum + (m.estimated_cost || 0), 0);
      
      const total = metrics.reduce((sum, m) => sum + (m.estimated_cost || 0), 0);

      const byModel: Record<string, number> = {};
      const byOperation: Record<string, number> = {};

      for (const m of metrics) {
        byModel[m.model || 'unknown'] = (byModel[m.model || 'unknown'] || 0) + (m.estimated_cost || 0);
        byOperation[m.operation_type || 'unknown'] = (byOperation[m.operation_type || 'unknown'] || 0) + (m.estimated_cost || 0);
      }

      return {
        daily,
        monthly,
        total,
        byModel,
        byOperation,
      };
    } catch (error) {
      aiLogger.error('Failed to get cost summary', error as Error, {
        correlationId: aiLogger.getCorrelationId(),
      });
      return {
        daily: 0,
        monthly: 0,
        total: 0,
        byModel: {},
        byOperation: {},
      };
    }
  }
}

// Singleton instance
export const aiMetrics = new AIMetrics();

