import { getAIConfig } from './ai-config';
import { aiLogger } from './ai-logger';
import { createClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/integrations/supabase/types';
import { createHash } from 'crypto';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const supabase = createClient<Database>(supabaseUrl, supabaseKey);

export type OperationType = 'quote_processing' | 'rule_authoring' | 'validation' | 'other';

export interface AuditLogEntry {
  userId?: string;
  organizationId?: string;
  operationType: OperationType;
  inputHash: string;
  outputHash?: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCost: number;
  success: boolean;
  errorMessage?: string;
  correlationId: string;
  metadata?: Record<string, unknown>;
}

class AIAudit {
  private config = getAIConfig();

  /**
   * Hash sensitive data for audit trail
   */
  private hashData(data: string): string {
    return createHash('sha256').update(data).digest('hex');
  }

  /**
   * Log AI operation to audit trail
   */
  async logOperation(entry: AuditLogEntry): Promise<void> {
    if (!this.config.enableAuditLogging) {
      return;
    }

    try {
      // Store in database if table exists
      const { error } = await supabase
        .from('ai_operations')
        .insert({
          user_id: entry.userId || null,
          organization_id: entry.organizationId || null,
          operation_type: entry.operationType,
          input_hash: entry.inputHash,
          output_hash: entry.outputHash || null,
          model: entry.model,
          input_tokens: entry.inputTokens,
          output_tokens: entry.outputTokens,
          total_tokens: entry.totalTokens,
          estimated_cost: entry.estimatedCost,
          success: entry.success,
          error_message: entry.errorMessage || null,
          correlation_id: entry.correlationId,
          metadata: (entry.metadata || {}) as Json,
          created_at: new Date().toISOString(),
        });

      if (error) {
        // Table might not exist yet, log but don't fail
        aiLogger.debug('Could not store audit log in database (table may not exist)', {
          correlationId: entry.correlationId,
          error: error.message,
        });
      }

      // Also log to structured logger
      aiLogger.logOperation(
        entry.operationType,
        `AI operation ${entry.success ? 'succeeded' : 'failed'}`,
        {
          context: {
            correlationId: entry.correlationId,
            userId: entry.userId,
            organizationId: entry.organizationId,
            model: entry.model,
            operationType: entry.operationType,
          },
          tokenUsage: {
            inputTokens: entry.inputTokens,
            outputTokens: entry.outputTokens,
            totalTokens: entry.totalTokens,
            estimatedCost: entry.estimatedCost,
          },
          error: entry.errorMessage ? new Error(entry.errorMessage) : undefined,
        }
      );
    } catch (error) {
      // Audit logging should not break the main flow
      aiLogger.error('Failed to log audit entry', error as Error, {
        correlationId: entry.correlationId,
      });
    }
  }

  /**
   * Create audit log entry from operation
   */
  createAuditEntry(
    operationType: OperationType,
    input: string,
    output: string | null,
    model: string,
    tokenUsage: {
      inputTokens: number;
      outputTokens: number;
      totalTokens: number;
      estimatedCost: number;
    },
    success: boolean,
    options: {
      userId?: string;
      organizationId?: string;
      errorMessage?: string;
      metadata?: Record<string, unknown>;
    } = {}
  ): AuditLogEntry {
    const correlationId = aiLogger.getCorrelationId();
    const inputHash = this.hashData(input);
    const outputHash = output ? this.hashData(output) : undefined;

    return {
      userId: options.userId,
      organizationId: options.organizationId,
      operationType,
      inputHash,
      outputHash,
      model,
      inputTokens: tokenUsage.inputTokens,
      outputTokens: tokenUsage.outputTokens,
      totalTokens: tokenUsage.totalTokens,
      estimatedCost: tokenUsage.estimatedCost,
      success,
      errorMessage: options.errorMessage,
      correlationId,
      metadata: options.metadata,
    };
  }

  /**
   * Query audit logs
   */
  async queryAuditLogs(filters: {
    userId?: string;
    organizationId?: string;
    operationType?: OperationType;
    startDate?: Date;
    endDate?: Date;
    success?: boolean;
    limit?: number;
  }): Promise<AuditLogEntry[]> {
    try {
      let query = supabase
        .from('ai_operations')
        .select('*')
        .order('created_at', { ascending: false });

      if (filters.userId) {
        query = query.eq('user_id', filters.userId);
      }
      if (filters.organizationId) {
        query = query.eq('organization_id', filters.organizationId);
      }
      if (filters.operationType) {
        query = query.eq('operation_type', filters.operationType);
      }
      if (filters.startDate) {
        query = query.gte('created_at', filters.startDate.toISOString());
      }
      if (filters.endDate) {
        query = query.lte('created_at', filters.endDate.toISOString());
      }
      if (filters.success !== undefined) {
        query = query.eq('success', filters.success);
      }
      if (filters.limit) {
        query = query.limit(filters.limit);
      }

      const { data, error } = await query;

      if (error) {
        throw error;
      }

      return (data || []).map(row => ({
        userId: row.user_id || undefined,
        organizationId: row.organization_id || undefined,
        operationType: row.operation_type as OperationType,
        inputHash: row.input_hash,
        outputHash: row.output_hash || undefined,
        model: row.model,
        inputTokens: row.input_tokens,
        outputTokens: row.output_tokens,
        totalTokens: row.total_tokens,
        estimatedCost: row.estimated_cost,
        success: row.success,
        errorMessage: row.error_message || undefined,
        correlationId: row.correlation_id,
        metadata: row.metadata as Record<string, unknown> || {},
      }));
    } catch (error) {
      aiLogger.error('Failed to query audit logs', error as Error, {
        correlationId: aiLogger.getCorrelationId(),
      });
      return [];
    }
  }
}

// Singleton instance
export const aiAudit = new AIAudit();

