-- Add 'draft' status to quote_status enum
-- This allows AI-created quotes to have a separate status from Salesforce-managed quotes

-- First, create a new enum type with the additional 'draft' value
CREATE TYPE quote_status_new AS ENUM ('auto-accept', 'auto-fail', 'flag-review', 'draft');

-- Update the quotes table to use the new enum
ALTER TABLE quotes ALTER COLUMN status TYPE quote_status_new USING status::text::quote_status_new;

-- Drop the old enum and rename the new one
DROP TYPE quote_status;
ALTER TYPE quote_status_new RENAME TO quote_status;

-- Add a comment to document the status meanings
COMMENT ON TYPE quote_status IS 'Quote status enum: auto-accept (approved), auto-fail (rejected), flag-review (needs review), draft (AI-created, pending approval)';
