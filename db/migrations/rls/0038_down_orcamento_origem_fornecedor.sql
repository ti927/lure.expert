-- Reversa da 0038. Perda declarada: as séries de orçamento levadas da mesa de
-- negociação (source = 'fornecedor'), que o CHECK antigo recusaria. As
-- ocorrências (budget_entries) caem por CASCADE. A mesa em si fica intacta —
-- dá para levar de novo depois de reaplicar a 0038.
--
-- O DELETE vem ANTES de recriar o CHECK: com linhas 'fornecedor' presentes, o
-- ADD CONSTRAINT falharia. Idempotente.

DROP INDEX IF EXISTS idx_budget_series_fornecedor;

DELETE FROM budget_series WHERE source = 'fornecedor';

ALTER TABLE budget_series DROP CONSTRAINT IF EXISTS budget_series_source_chk;
ALTER TABLE budget_series ADD CONSTRAINT budget_series_source_chk
  CHECK (source IN ('manual', 'copia_realizado', 'csv', 'recorrencia_detectada', 'duplicacao', 'folha'));
