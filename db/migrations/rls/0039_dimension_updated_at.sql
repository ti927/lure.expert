-- 0039: Adiciona updated_at em business_units e cost_centers
-- As duas tabelas de dimensão da Fase 3 nasceram sem updated_at,
-- enquanto contacts e legal_entities já o tinham.
-- Sem ela não há como saber quando uma UEN ou CC foi renomeado.

BEGIN;

-- business_units
ALTER TABLE business_units
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Backfill: updated_at = created_at para linhas existentes
UPDATE business_units SET updated_at = created_at WHERE updated_at = now();

CREATE OR REPLACE FUNCTION update_business_units_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_business_units_updated_at ON business_units;
CREATE TRIGGER trg_business_units_updated_at
  BEFORE UPDATE ON business_units
  FOR EACH ROW EXECUTE FUNCTION update_business_units_updated_at();

-- cost_centers
ALTER TABLE cost_centers
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE cost_centers SET updated_at = created_at WHERE updated_at = now();

CREATE OR REPLACE FUNCTION update_cost_centers_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_cost_centers_updated_at ON cost_centers;
CREATE TRIGGER trg_cost_centers_updated_at
  BEFORE UPDATE ON cost_centers
  FOR EACH ROW EXECUTE FUNCTION update_cost_centers_updated_at();

COMMIT;
