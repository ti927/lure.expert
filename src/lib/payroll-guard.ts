// O guarda que mantém só leitura, no orçamento, as séries geradas noutro lugar:
// a folha (quadro de pessoal) e as levadas da mesa de negociação (fornecedores).
//
// Mora em arquivo próprio, sem importar nada do orçamento além dos tipos, para
// `budget-scope` poder chamá-lo sem ciclo de importação (`payroll-write` importa
// de `budget-scope`). Reexportado por `payroll-write`.
//
// Por que TODO caminho de edição recusa, inclusive as prévias: os campos de
// regra de uma série `folha` (start_month, occurrences, seasonal_amounts) NÃO
// descrevem as ocorrências dela — o PJ lança em meses não contíguos e o 13º sai
// partido em parcelas. Reexpandir a regra, ou planejar sobre ela, produziria
// outra folha. A edição é no quadro de pessoal; a geração refaz as séries. A
// série do fornecedor segue a mesma regra por outro motivo: reenviar da mesa
// apaga e regrava, e um ajuste feito aqui sumiria sem aviso (Decisão 34).

import { sql } from 'drizzle-orm'
import type { db } from '@/db'
import { RECUSA_FOLHA, RECUSA_FORNECEDOR, travaDaOrigem } from './budget-types'

export { RECUSA_FOLHA, RECUSA_FORNECEDOR }

type Exec = Pick<typeof db, 'execute'>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A recusa se a série (desta organização) vem da folha ou da mesa; `null` caso contrário. */
export async function recusaSeOrigemTravada(exec: Exec, organizationId: string, seriesId: string): Promise<string | null> {
  if (!UUID.test(seriesId)) return null
  const r = await exec.execute<{ source: string }>(sql`
    SELECT source FROM budget_series
     WHERE id = ${seriesId}::uuid AND organization_id = ${organizationId}::uuid`)
  return travaDaOrigem(r[0]?.source)
}
