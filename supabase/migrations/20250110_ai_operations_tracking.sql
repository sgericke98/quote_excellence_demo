-- AI Operations Tracking Migration
-- Creates tables for audit trail, usage metrics, and rate limiting state

-- Ensure uuid support exists
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Operation type enum
CREATE TYPE ai_operation_type AS ENUM ('quote_processing', 'rule_authoring', 'validation', 'other');

-- AI Operations table for audit trail
CREATE TABLE IF NOT EXISTS ai_operations (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid,
  organization_id uuid,
  operation_type ai_operation_type NOT NULL,
  input_hash text NOT NULL,
  output_hash text,
  model text NOT NULL,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  total_tokens integer NOT NULL DEFAULT 0,
  estimated_cost numeric(10, 6) NOT NULL DEFAULT 0,
  success boolean NOT NULL DEFAULT true,
  error_message text,
  correlation_id text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- AI Usage Metrics table for cost tracking
CREATE TABLE IF NOT EXISTS ai_usage_metrics (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid,
  organization_id uuid,
  operation_type text NOT NULL,
  model text NOT NULL,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  total_tokens integer NOT NULL DEFAULT 0,
  estimated_cost numeric(10, 6) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- AI Rate Limits table for rate limiting state (optional, for persistent rate limiting)
CREATE TABLE IF NOT EXISTS ai_rate_limits (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  identifier_key text NOT NULL,
  window_type text NOT NULL CHECK (window_type IN ('minute', 'hour', 'day')),
  request_count integer NOT NULL DEFAULT 0,
  reset_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(identifier_key, window_type, reset_at)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_ai_operations_user_id ON ai_operations(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_operations_organization_id ON ai_operations(organization_id);
CREATE INDEX IF NOT EXISTS idx_ai_operations_operation_type ON ai_operations(operation_type);
CREATE INDEX IF NOT EXISTS idx_ai_operations_created_at ON ai_operations(created_at);
CREATE INDEX IF NOT EXISTS idx_ai_operations_correlation_id ON ai_operations(correlation_id);

CREATE INDEX IF NOT EXISTS idx_ai_usage_metrics_user_id ON ai_usage_metrics(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_usage_metrics_organization_id ON ai_usage_metrics(organization_id);
CREATE INDEX IF NOT EXISTS idx_ai_usage_metrics_created_at ON ai_usage_metrics(created_at);
CREATE INDEX IF NOT EXISTS idx_ai_usage_metrics_operation_type ON ai_usage_metrics(operation_type);

CREATE INDEX IF NOT EXISTS idx_ai_rate_limits_identifier ON ai_rate_limits(identifier_key, window_type);
CREATE INDEX IF NOT EXISTS idx_ai_rate_limits_reset_at ON ai_rate_limits(reset_at);

-- RLS Policies (if RLS is enabled)
-- Allow users to read their own operations
ALTER TABLE ai_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_usage_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_rate_limits ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own operations
CREATE POLICY "Users can view own ai_operations"
  ON ai_operations FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Service role can insert operations
CREATE POLICY "Service role can insert ai_operations"
  ON ai_operations FOR INSERT
  WITH CHECK (true);

-- Policy: Users can view their own usage metrics
CREATE POLICY "Users can view own ai_usage_metrics"
  ON ai_usage_metrics FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Service role can insert usage metrics
CREATE POLICY "Service role can insert ai_usage_metrics"
  ON ai_usage_metrics FOR INSERT
  WITH CHECK (true);

-- Policy: Service role can manage rate limits
CREATE POLICY "Service role can manage ai_rate_limits"
  ON ai_rate_limits FOR ALL
  USING (true);

-- Function to clean up old rate limit entries
CREATE OR REPLACE FUNCTION cleanup_expired_rate_limits()
RETURNS void AS $$
BEGIN
  DELETE FROM ai_rate_limits
  WHERE reset_at < now() - interval '1 day';
END;
$$ LANGUAGE plpgsql;

-- Function to get daily cost summary
CREATE OR REPLACE FUNCTION get_daily_ai_cost(p_user_id uuid DEFAULT NULL, p_organization_id uuid DEFAULT NULL)
RETURNS numeric AS $$
DECLARE
  total_cost numeric;
BEGIN
  SELECT COALESCE(SUM(estimated_cost), 0) INTO total_cost
  FROM ai_usage_metrics
  WHERE created_at >= date_trunc('day', now())
    AND (p_user_id IS NULL OR user_id = p_user_id)
    AND (p_organization_id IS NULL OR organization_id = p_organization_id);
  
  RETURN total_cost;
END;
$$ LANGUAGE plpgsql;

-- Function to get monthly cost summary
CREATE OR REPLACE FUNCTION get_monthly_ai_cost(p_user_id uuid DEFAULT NULL, p_organization_id uuid DEFAULT NULL)
RETURNS numeric AS $$
DECLARE
  total_cost numeric;
BEGIN
  SELECT COALESCE(SUM(estimated_cost), 0) INTO total_cost
  FROM ai_usage_metrics
  WHERE created_at >= date_trunc('month', now())
    AND (p_user_id IS NULL OR user_id = p_user_id)
    AND (p_organization_id IS NULL OR organization_id = p_organization_id);
  
  RETURN total_cost;
END;
$$ LANGUAGE plpgsql;

-- Comments for documentation
COMMENT ON TABLE ai_operations IS 'Audit trail for all AI operations with compliance tracking';
COMMENT ON TABLE ai_usage_metrics IS 'Token usage and cost metrics for AI operations';
COMMENT ON TABLE ai_rate_limits IS 'Rate limiting state for AI requests (optional persistent storage)';

COMMENT ON COLUMN ai_operations.input_hash IS 'SHA-256 hash of input for privacy compliance';
COMMENT ON COLUMN ai_operations.output_hash IS 'SHA-256 hash of output for privacy compliance';
COMMENT ON COLUMN ai_operations.correlation_id IS 'Request correlation ID for tracing';

