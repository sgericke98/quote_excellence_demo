-- Validation rule refactor to support data-driven configuration
-- Enables AI/agent authored validation logic stored in Supabase

-- Ensure uuid support exists
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Status enum for authored rules
CREATE TYPE validation_rule_status AS ENUM ('draft', 'active', 'archived');

-- Store reusable validation categories
CREATE TABLE IF NOT EXISTS validation_categories (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  key text NOT NULL UNIQUE,
  name text NOT NULL UNIQUE,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- New metadata for validation rules
ALTER TABLE validation_rules
  ADD COLUMN IF NOT EXISTS category_id uuid,
  ADD COLUMN IF NOT EXISTS rule_type text DEFAULT 'presence',
  ADD COLUMN IF NOT EXISTS rule_config jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS status validation_rule_status NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS created_by text,
  ADD COLUMN IF NOT EXISTS updated_by text,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Backfill status from legacy is_active flag when present
UPDATE validation_rules
SET status = CASE
  WHEN is_active IS NULL THEN status
  WHEN is_active THEN 'active'
  ELSE 'archived'
END;

-- Seed default validation categories
INSERT INTO validation_categories (key, name, description, sort_order)
VALUES
  ('customer_contract_basics', 'Customer & Contract Basics', 'Validates core account, contract, and opportunity metadata', 1),
  ('product_sku_integrity', 'Product/SKU Integrity', 'Ensures product configuration fields are populated and consistent', 2),
  ('licensing_metrics', 'Licensing Metrics & Quantities', 'Checks volume, thresholds, and licensing metrics', 3),
  ('pricing_discounting', 'Pricing & Discounting', 'Validates pricing accuracy, discount limits, and currency handling', 4),
  ('compliance_security', 'Compliance & Security', 'Compliance posture, residency, and security gating checks', 5),
  ('terms_conditions', 'Terms & Conditions', 'Commercial term alignment and close-plan hygiene', 6)
ON CONFLICT (key) DO NOTHING;

-- Map existing rules to new categories using legacy category names when available
UPDATE validation_rules vr
SET category_id = vc.id
FROM validation_categories vc
WHERE vr.category = vc.name;

-- Ensure uncategorized rules have a valid bucket before enforcing constraints
INSERT INTO validation_categories (key, name, description, sort_order)
VALUES ('uncategorized', 'Uncategorized', 'Auto-generated fallback category for legacy rules', 99)
ON CONFLICT (key) DO NOTHING;

UPDATE validation_rules
SET category_id = (
  SELECT id FROM validation_categories WHERE key = 'uncategorized'
)
WHERE category_id IS NULL;

-- Drop legacy category column once backfill is complete (no longer needed)
ALTER TABLE validation_rules
  DROP COLUMN IF EXISTS category;

-- Make category relationship required going forward
ALTER TABLE validation_rules
  ADD CONSTRAINT validation_rules_category_fkey
  FOREIGN KEY (category_id) REFERENCES validation_categories(id)
  ON DELETE RESTRICT;

-- Ensure rule_type/config are required for authored rules
ALTER TABLE validation_rules
  ALTER COLUMN rule_type SET NOT NULL,
  ALTER COLUMN rule_config SET NOT NULL;

-- Reset quote validation materialized data to avoid stale references
TRUNCATE TABLE quote_validations;

-- Helper CTE to avoid repetition when building config payloads
WITH base_rules AS (
  SELECT id, name FROM validation_rules
)
UPDATE validation_rules vr
SET metadata = jsonb_build_object('schema_version', 1)
FROM base_rules br
WHERE vr.id = br.id;

-- Customer & Contract Basics -------------------------------------------------

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('company_id'),
      'status_if_present', 'passed',
      'status_if_missing', 'failed',
      'message_if_present', 'Legal entity is active and properly configured',
      'message_if_missing', 'Legal entity not specified or invalid'
    )
WHERE name = 'Legal entity validation';

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('region', 'companies.region'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', 'Sales region ({{value}}) is properly configured',
      'message_if_missing', 'Sales region not specified'
    )
WHERE name = 'Regional alignment';

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('industry', 'companies.industry'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', '{{value}} industry classification verified',
      'message_if_missing', 'Industry classification not specified'
    )
WHERE name = 'Industry classification';

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('opportunity_type'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', '{{value}} opportunity type is valid',
      'message_if_missing', 'Opportunity type not specified'
    )
WHERE name = 'Opportunity type validation';

-- Product/SKU Integrity -----------------------------------------------------

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('primary_sku'),
      'status_if_present', 'passed',
      'status_if_missing', 'failed',
      'message_if_present', 'SKU {{value}} found in active price book',
      'message_if_missing', 'Primary SKU not specified'
    )
WHERE name = 'SKU existence';

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('product_family'),
      'status_if_present', 'passed',
      'status_if_missing', 'failed',
      'message_if_present', 'Product family {{value}} is valid',
      'message_if_missing', 'Product family not specified'
    )
WHERE name = 'Product family validation';

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('unit_of_measure'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', 'Unit of measure ({{value}}) is correct for product',
      'message_if_missing', 'Unit of measure not specified'
    )
WHERE name = 'Unit of measure validation';

UPDATE validation_rules
SET rule_type = 'all_presence',
    rule_config = jsonb_build_object(
      'check', 'all_presence',
      'field_paths', jsonb_build_array('product_family', 'primary_sku'),
      'status_if_all_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_all_present', 'No conflicting bundles or double-billing detected',
      'message_if_missing', 'Bundle validation requires product family and SKU specification'
    )
WHERE name = 'Bundle rules';

-- Licensing Metrics & Quantities -------------------------------------------

UPDATE validation_rules
SET rule_type = 'numeric_min',
    rule_config = jsonb_build_object(
      'check', 'numeric_min',
      'field_path', 'quantity',
      'min', 1,
      'inclusive', true,
      'status_if_met', 'passed',
      'status_if_below', 'failed',
      'message_if_met', '{{value}} specified',
      'message_if_below', 'Quantity not specified or invalid',
      'value_format', 'number',
      'unit_field_path', 'unit_of_measure'
    )
WHERE name = 'Quantity validation';

UPDATE validation_rules
SET rule_type = 'numeric_thresholds',
    rule_config = jsonb_build_object(
      'check', 'numeric_thresholds',
      'field_path', 'quantity',
      'thresholds', jsonb_build_array(
        jsonb_build_object('min', 1000, 'status', 'passed', 'message', 'Quantity meets minimum threshold (1,000+ units)')
      ),
      'default', jsonb_build_object('status', 'warning', 'message', 'Quantity ({{value}}) below recommended minimum (1,000 units)'),
      'value_format', 'number',
      'unit_field_path', 'unit_of_measure'
    )
WHERE name = 'Minimum threshold';

UPDATE validation_rules
SET rule_type = 'numeric_thresholds',
    rule_config = jsonb_build_object(
      'check', 'numeric_thresholds',
      'field_path', 'quantity',
      'thresholds', jsonb_build_array(
        jsonb_build_object('min', 10000, 'status', 'passed', 'message', 'Enterprise volume tier qualified'),
        jsonb_build_object('min', 5000, 'status', 'warning', 'message', 'Mid-market volume tier - consider enterprise pricing')
      ),
      'default', jsonb_build_object('status', 'passed', 'message', 'Standard volume tier'),
      'value_format', 'number'
    )
WHERE name = 'Volume tier validation';

-- Pricing & Discounting -----------------------------------------------------

UPDATE validation_rules
SET rule_type = 'numeric_min',
    rule_config = jsonb_build_object(
      'check', 'numeric_min',
      'field_path', 'total_value',
      'min', 0,
      'inclusive', false,
      'status_if_met', 'passed',
      'status_if_below', 'failed',
      'message_if_met', 'Total value {{value}} is valid',
      'message_if_below', 'Total value not specified or invalid',
      'value_format', 'currency',
      'currency_field_path', 'currency'
    )
WHERE name = 'Total value validation';

UPDATE validation_rules
SET rule_type = 'numeric_thresholds',
    rule_config = jsonb_build_object(
      'check', 'numeric_thresholds',
      'field_path', 'discount_percentage',
      'thresholds', jsonb_build_array(
        jsonb_build_object('max', 20, 'status', 'passed', 'message', 'Discount {{value}} within standard limits'),
        jsonb_build_object('min', 20, 'inclusive_min', false, 'max', 30, 'status', 'warning', 'message', 'Discount {{value}} requires manager approval')
      ),
      'default', jsonb_build_object('status', 'failed', 'message', 'Discount {{value}} requires VP approval'),
      'value_format', 'percentage'
    )
WHERE name = 'Discount authorization';

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('product_family'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', 'Pricing matches {{value}} price book',
      'message_if_missing', 'Price book alignment cannot be verified'
    )
WHERE name = 'Price book alignment';

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('currency'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', 'Currency ({{value}}) matches customer billing region',
      'message_if_missing', 'Currency not specified'
    )
WHERE name = 'Currency validation';

UPDATE validation_rules
SET rule_type = 'multi_numeric_min',
    rule_config = jsonb_build_object(
      'check', 'multi_numeric_min',
      'field_paths', jsonb_build_array('list_price', 'net_price'),
      'min', 0,
      'inclusive', false,
      'status_if_met', 'passed',
      'status_if_below', 'warning',
      'message_if_met', 'List price and net price are consistent',
      'message_if_below', 'Price consistency cannot be verified',
      'value_format', 'currency_pair',
      'currency_field_path', 'currency'
    )
WHERE name = 'Price consistency';

-- Compliance & Security -----------------------------------------------------

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('data_residency'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', 'Data residency ({{value}}) requirements met',
      'message_if_missing', 'Data residency not specified'
    )
WHERE name = 'Data residency';

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('industry', 'companies.industry'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', '{{value}} industry compliance verified',
      'message_if_missing', 'Industry compliance cannot be verified'
    )
WHERE name = 'Industry compliance';

UPDATE validation_rules
SET rule_type = 'value_match',
    rule_config = jsonb_build_object(
      'check', 'value_match',
      'field_path', 'status',
      'cases', jsonb_build_array(
        jsonb_build_object('equals', 'flag-review', 'status', 'warning', 'message', 'Additional security review required')
      ),
      'default', jsonb_build_object('status', 'passed', 'message', 'Standard security clearance sufficient')
    )
WHERE name = 'Security clearance';

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('region', 'companies.region'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', '{{value}} regional compliance requirements met',
      'message_if_missing', 'Regional compliance cannot be verified'
    )
WHERE name = 'Regional compliance';

-- Terms & Conditions --------------------------------------------------------

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('term_length'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', 'Term length ({{value}}) is valid',
      'message_if_missing', 'Term length not specified'
    )
WHERE name = 'Term length validation';

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('close_date'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', 'Close date ({{value}}) is within acceptable range',
      'message_if_missing', 'Close date not specified'
    )
WHERE name = 'Close date validation';

UPDATE validation_rules
SET rule_type = 'numeric_thresholds',
    rule_config = jsonb_build_object(
      'check', 'numeric_thresholds',
      'field_path', 'probability',
      'thresholds', jsonb_build_array(
        jsonb_build_object('min', 50, 'status', 'passed', 'message', 'High probability ({{value}}) - strong deal'),
        jsonb_build_object('min', 25, 'status', 'warning', 'message', 'Medium probability ({{value}}) - requires attention')
      ),
      'default', jsonb_build_object('status', 'failed', 'message', 'Low probability ({{value}}) - high risk'),
      'value_format', 'percentage'
    )
WHERE name = 'Probability assessment';

UPDATE validation_rules
SET rule_type = 'presence',
    rule_config = jsonb_build_object(
      'check', 'presence',
      'field_paths', jsonb_build_array('master_terms'),
      'status_if_present', 'passed',
      'status_if_missing', 'warning',
      'message_if_present', 'Contract terms ({{value}}) are properly configured',
      'message_if_missing', 'Master terms not specified'
    )
WHERE name = 'Contract terms';

-- Enforce new constraints now that data has been populated
ALTER TABLE validation_rules
  ALTER COLUMN category_id SET NOT NULL;

COMMENT ON TABLE validation_categories IS 'Validation categories for dynamic quote checks';
COMMENT ON COLUMN validation_rules.rule_type IS 'Determines how rule_config is interpreted by the application validation engine';
COMMENT ON COLUMN validation_rules.rule_config IS 'JSON payload describing the rule DSL authored via AI or human tooling';
COMMENT ON COLUMN validation_rules.status IS 'Lifecycle state for validation rule (draft/active/archived)';

