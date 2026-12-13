-- Reversa da 0039: remove updated_at de business_units e cost_centers
BEGIN;

DROP TRIGGER IF EXISTS trg_business_units_updated_at ON business_units;
DROP FUNCTION IF EXISTS update_business_units_updated_at();
ALTER TABLE business_units DROP COLUMN IF EXISTS updated_at;

DROP TRIGGER IF EXISTS trg_cost_centers_updated_at ON cost_centers;
DROP FUNCTION IF EXISTS update_cost_centers_updated_at();
ALTER TABLE cost_centers DROP COLUMN IF EXISTS updated_at;

COMMIT;
