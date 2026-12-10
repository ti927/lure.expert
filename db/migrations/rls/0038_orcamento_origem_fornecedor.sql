-- Da mesa de negociação para o orçamento (10/dez/2026).
--
-- O botão "Levar ao orçamento" da mesa de /fornecedores grava séries de orçamento
-- com source = 'fornecedor'. A identidade do fornecedor (a chave de texto da
-- Decisão 33) e o que foi negociado vão em `budget_series.metadata.fornecedor` —
-- sem coluna nova. Reenviar substitui só as séries daquele fornecedor naquela
-- versão, o mesmo modelo da origem 'folha' (Decisão 32). Ver Decisão 34.
--
-- Só o CHECK muda. `budget_entries` não tem coluna de origem.
-- Idempotente: DROP IF EXISTS + ADD.

ALTER TABLE budget_series DROP CONSTRAINT IF EXISTS budget_series_source_chk;
ALTER TABLE budget_series ADD CONSTRAINT budget_series_source_chk
  CHECK (source IN ('manual', 'copia_realizado', 'csv', 'recorrencia_detectada', 'duplicacao', 'folha', 'fornecedor'));

-- O selo da mesa procura as séries de um fornecedor dentro da organização.
CREATE INDEX IF NOT EXISTS idx_budget_series_fornecedor
  ON budget_series (organization_id, (metadata->'fornecedor'->>'chave'))
  WHERE source = 'fornecedor';
