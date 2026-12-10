/**
 * Confere, SÓ LENDO, que a 0038 foi aplicada: o CHECK de origem aceita
 * 'fornecedor' (e mantém as demais) e o índice parcial existe.
 *
 *   DATABASE_URL=<pooler> npx tsx --env-file=.env.local scripts/confere-0038.ts
 */
import { db } from '@/db'
import { sql } from 'drizzle-orm'

async function main() {
  const [r] = await db.execute<{ def: string | null; ix: number }>(sql`
    SELECT (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'budget_series_source_chk') AS def,
           (SELECT count(*)::int FROM pg_indexes WHERE indexname = 'idx_budget_series_fornecedor') AS ix`)
  const checks: [boolean, string][] = [
    [/'fornecedor'/.test(r.def ?? ''), "CHECK aceita 'fornecedor'"],
    [['manual', 'copia_realizado', 'csv', 'recorrencia_detectada', 'duplicacao', 'folha'].every((s) => (r.def ?? '').includes(`'${s}'`)), 'CHECK mantém as 6 origens anteriores'],
    [r.ix === 1, 'índice idx_budget_series_fornecedor existe'],
  ]
  for (const [ok, l] of checks) console.log(`  ${ok ? 'OK   ' : 'FALHA'} ${l}`)
  process.exit(checks.every(([ok]) => ok) ? 0 : 1)
}
main().catch((e) => { console.error(e); process.exit(1) })
