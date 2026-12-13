/**
 * Da mesa de negociação para o orçamento (Decisão 34) — migration 0038 +
 * lib/fornecedores-orcamento.ts + o cálculo puro em lib/fornecedores-types.ts.
 *
 *   PERMITIR_BANCO_REMOTO=1 DATABASE_URL=<pooler> npx tsx --env-file=.env.local \
 *     scripts/verify-mesa-orcamento.ts
 *
 * A parte pura roda sem banco. A do banco roda TODA numa transação que termina em
 * ROLLBACK: aplica a 0038, cria versões descartáveis na Quick Aviação, leva um
 * fornecedor real da mesa ao orçamento, confere, aplica a reversa e desfaz tudo.
 * Nada persiste. `lock_timeout` curto (lição de 27/out) — e a transação é curta,
 * porque o ALTER da 0038 segura `budget_series` até o ROLLBACK.
 */
import { db } from '@/db'
import { sql } from 'drizzle-orm'
import { readFileSync } from 'node:fs'
import { lerMesa, lerSaidasPorFornecedor, salvarItemMesa, tirarDaMesa } from '@/lib/fornecedores'
import { aplicarEnvio, lerEnviosRegistrados, lerOpcoesDeEnvio, preverEnvio, removerDoOrcamento } from '@/lib/fornecedores-orcamento'
import {
  aplicarReducao, curvaAbc, envioDesatualizado, mediaMensal, mesesBase, planejarEnvio,
  type LancamentoFornecedor,
} from '@/lib/fornecedores-types'
import { recusaSeOrigemTravada } from '@/lib/payroll-guard'
import { applySeriesDelete } from '@/lib/budget-scope'
import { applyDuplicateVersion } from '@/lib/budget-copy'
import { fetchBudgetRows } from '@/lib/budget-read'
import { RECUSA_FORNECEDOR, RECUSA_FOLHA, travaDaOrigem } from '@/lib/budget-types'

let ok = 0, falhas = 0
const t = (c: boolean, l: string) => { if (c) { ok++; console.log(`  OK    ${l}`) } else { falhas++; console.log(`  FALHA ${l}`) } }
class Reverter extends Error {}

const url = process.env.DATABASE_URL ?? ''
if (!/localhost:55432/.test(url) && !process.env.PERMITIR_BANCO_REMOTO) {
  console.error('ABORTADO: banco remoto sem PERMITIR_BANCO_REMOTO=1.')
  process.exit(2)
}
const IDA = readFileSync('db/migrations/rls/0038_orcamento_origem_fornecedor.sql', 'utf8')
const VOLTA = readFileSync('db/migrations/rls/0038_down_orcamento_origem_fornecedor.sql', 'utf8')
const QUICK = '54358d88-bf7d-489b-b07b-aecfc031401d'
const USER = '00000000-0000-0000-0000-000000000000'
const HOJE = '2026-12-10'
const PERIODO = { de: '2026-01-01', ate: HOJE }
const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

function lanc(p: Partial<LancamentoFornecedor> & { mes: string; valor: number }): LancamentoFornecedor {
  return {
    id: Math.random().toString(36), data: `${p.mes}-10`, grupo: 'Despesas', chave: 'C:x', fornecedor: 'X',
    identificacao: '', naturezaPai: 'P', natureza: p.naturezaId ? `N${p.naturezaId}` : '(sem natureza)',
    naturezaId: null, rateado: false, conta: '', descricao: '',
    costCenterId: null, businessUnitId: null, legalEntityId: null, contactId: null, ...p,
  }
}

function puras() {
  console.log('\n1. Cálculo puro (planejarEnvio)')
  const ativas = new Map([['a', 'Natureza A'], ['b', 'Natureza B'], ['c', 'Natureza C']])
  const base = ['2026-09', '2026-10', '2026-11']
  const comum = { fiscalYear: 2027, mesInicio: 1, base, naturezasAtivas: ativas, naturezaSemDestinoId: null }

  // 1 natureza, 1.000/mês, 10% → 900 por mês no gasto completo, 100 na economia
  const um = base.map((m) => lanc({ mes: m, valor: 1000, naturezaId: 'a' }))
  const p1 = planejarEnvio({ ...comum, lancamentos: um, item: { tipo: 'pct', reducao: 10 }, modo: 'completo', formato: 'media' })
  t(p1.series.length === 1 && p1.series[0].centavos.length === 12 && p1.series[0].centavos.every((c) => c === 90000), 'média: 1.000/mês com 10% → 12 × 900,00')
  t(p1.totalCentavos === 1080000, 'total anual 10.800,00')
  t(p1.referencia?.antes === 1000 && p1.referencia.depois === 900 && p1.referencia.economiaMensal === 100, 'referência = antes/depois/economia da mesa')
  const e1 = planejarEnvio({ ...comum, lancamentos: um, item: { tipo: 'pct', reducao: 10 }, modo: 'economia', formato: 'media' })
  t(e1.series[0].centavos.every((c) => c === 10000) && e1.totalCentavos === 120000, 'economia: 12 × 100,00')

  // a mesma conta que a mesa faz na tela
  const porMes: Record<string, number> = {}
  for (const l of um) porMes[l.mes] = (porMes[l.mes] ?? 0) + l.valor
  t(Math.round(aplicarReducao(mediaMensal(porMes, base), 'pct', 10).depois * 100) === p1.series[0].centavos[0], 'o mês do plano = aplicarReducao(mediaMensal) da linha da mesa')

  // 3 naturezas de peso igual, alvo 100,00 → 33,34 + 33,33 + 33,33 em cada mês
  const tres = base.flatMap((m) => ['a', 'b', 'c'].map((n) => lanc({ mes: m, valor: 100 / 3, naturezaId: n })))
  const p3 = planejarEnvio({ ...comum, lancamentos: tres, item: { tipo: 'valor', reducao: 0 }, modo: 'completo', formato: 'media' })
  const porMes3 = p3.meses.map((_, i) => soma(p3.series.map((s) => s.centavos[i])))
  t(p3.series.length === 3 && porMes3.every((c) => c === 10000), '3 naturezas: cada mês fecha 100,00 ao centavo (maior resto)')
  t(p3.series.map((s) => s.centavos[0]).sort().join() === '3333,3333,3334', 'a sobra de centavo vai a uma só natureza')

  // pesos diferentes: 750 em A e 250 em B, 20% → 600 / 200
  const dois = base.flatMap((m) => [lanc({ mes: m, valor: 750, naturezaId: 'a' }), lanc({ mes: m, valor: 250, naturezaId: 'b' })])
  const p2 = planejarEnvio({ ...comum, lancamentos: dois, item: { tipo: 'pct', reducao: 20 }, modo: 'completo', formato: 'media' })
  const pa = p2.series.find((s) => s.categoryId === 'a')!, pb = p2.series.find((s) => s.categoryId === 'b')!
  t(pa.centavos[0] === 60000 && pb.centavos[0] === 20000, 'proporção do gasto: 75% / 25% de 800,00')

  // redução zero no modo economia: nada a gravar
  const z = planejarEnvio({ ...comum, lancamentos: um, item: { tipo: 'pct', reducao: 0 }, modo: 'economia', formato: 'media' })
  t(z.series.length === 0 && z.totalCentavos === 0, 'economia com redução zero → nada')
  // redução em R$ maior que o gasto: completo zera, economia = o gasto inteiro
  const g = planejarEnvio({ ...comum, lancamentos: um, item: { tipo: 'valor', reducao: 5000 }, modo: 'completo', formato: 'media' })
  const ge = planejarEnvio({ ...comum, lancamentos: um, item: { tipo: 'valor', reducao: 5000 }, modo: 'economia', formato: 'media' })
  t(g.series.length === 0 && ge.series[0].centavos[0] === 100000, 'R$ acima do gasto: completo zera, economia = 1.000,00')

  // sem natureza e natureza inativa
  const misto = base.flatMap((m) => [lanc({ mes: m, valor: 600, naturezaId: 'a' }), lanc({ mes: m, valor: 300 }), lanc({ mes: m, valor: 100, naturezaId: 'zz', natureza: 'Velha' })])
  const pm = planejarEnvio({ ...comum, lancamentos: misto, item: { tipo: 'pct', reducao: 0 }, modo: 'completo', formato: 'media' })
  t(pm.series.length === 1 && pm.series[0].centavos[0] === 60000, 'só a natureza ativa vira série')
  t(pm.semDestino.length === 2 && pm.semDestino.some((s) => s.motivo === 'Sem natureza' && s.totalCentavos === 360000)
    && pm.semDestino.some((s) => s.motivo === 'Natureza inativa: Velha' && s.totalCentavos === 120000), 'sem natureza e inativa ficam de fora, com motivo e valor')
  const pmd = planejarEnvio({ ...comum, naturezaSemDestinoId: 'b', lancamentos: misto, item: { tipo: 'pct', reducao: 0 }, modo: 'completo', formato: 'media' })
  t(pmd.semDestino.length === 0 && pmd.series.find((s) => s.categoryId === 'b')?.centavos[0] === 40000, 'escolhida uma natureza, o sem destino vai para ela')

  // mês a mês do ano anterior: jan 100, jul 700, resto zero; 10%
  const saz = [lanc({ mes: '2026-01', valor: 100, naturezaId: 'a' }), lanc({ mes: '2026-07', valor: 700, naturezaId: 'a' })]
  const ps = planejarEnvio({ ...comum, lancamentos: saz, item: { tipo: 'pct', reducao: 10 }, modo: 'completo', formato: 'mes_a_mes' })
  t(ps.series[0].centavos[0] === 9000 && ps.series[0].centavos[6] === 63000 && ps.series[0].centavos[3] === 0, 'mês a mês: jan 90, jul 630, abr zero')
  t(ps.referencia === null, 'mês a mês não tem a média de referência')
  // R$/mês no mês a mês: limitado ao gasto de cada mês
  const psv = planejarEnvio({ ...comum, lancamentos: saz, item: { tipo: 'valor', reducao: 200 }, modo: 'economia', formato: 'mes_a_mes' })
  t(psv.series[0].centavos[0] === 10000 && psv.series[0].centavos[6] === 20000, 'R$/mês no mês a mês: economia limitada ao gasto do mês')

  // mês inicial
  const p7 = planejarEnvio({ ...comum, mesInicio: 7, lancamentos: um, item: { tipo: 'pct', reducao: 10 }, modo: 'completo', formato: 'media' })
  t(p7.meses.length === 6 && p7.meses[0] === '2027-07' && p7.totalCentavos === 540000, 'a partir de julho: 6 meses')

  t(!envioDesatualizado({ tipo: 'pct', reducao: 10 }, { tipo: 'pct', reducao: 10 }) && envioDesatualizado({ tipo: 'pct', reducao: 10 }, { tipo: 'pct', reducao: 12 })
    && envioDesatualizado({ tipo: 'pct', reducao: 10 }, { tipo: 'valor', reducao: 10 }), 'desatualizado compara tipo e redução')
  t(travaDaOrigem('fornecedor') === RECUSA_FORNECEDOR && travaDaOrigem('folha') === RECUSA_FOLHA && travaDaOrigem('manual') === null, 'travaDaOrigem: folha e fornecedor travados, manual livre')
}

async function noBanco() {
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '3s'`)
      await tx.execute(sql`SET LOCAL statement_timeout = '60s'`)

      console.log('\n2. Migration 0038')
      await tx.execute(sql.raw(IDA))
      const [c] = await tx.execute<{ def: string }>(sql`
        SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'budget_series_source_chk'`)
      t(/'fornecedor'/.test(c.def) && /'folha'/.test(c.def) && /'manual'/.test(c.def), 'CHECK de origem aceita fornecedor e mantém as demais')
      const [ix] = await tx.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM pg_indexes WHERE indexname = 'idx_budget_series_fornecedor'`)
      t(ix.n === 1, 'índice parcial da chave do fornecedor')
      await tx.execute(sql.raw(IDA))
      t(true, 'a migration é idempotente')

      console.log('\n3. Preparação (Quick Aviação, tudo revertido)')
      const mesa = await lerMesa(tx, QUICK)
      t(mesa.length > 0, `a mesa da Quick tem ${mesa.length} fornecedor(es)`)
      // O fornecedor da mesa com mais gasto nos meses-base — o mesmo cálculo da tela.
      const despesas = (await lerSaidasPorFornecedor(tx, QUICK, PERIODO)).filter((l) => l.grupo === 'Despesas')
      const abc = new Map(curvaAbc(despesas).map((r) => [r.chave, r]))
      const base = mesesBase(PERIODO.ate, HOJE)
      const alvo = mesa.map((i) => ({ i, antes: abc.get(i.chave) ? mediaMensal(abc.get(i.chave)!.porMes, base) : 0 }))
        .sort((a, b) => b.antes - a.antes)[0]
      t(alvo.antes > 0, `fornecedor de teste: ${alvo.i.rotulo} (${alvo.antes.toFixed(2)}/mês antes)`)
      const chave = alvo.i.chave
      await salvarItemMesa(tx, QUICK, USER, { chave, rotulo: alvo.i.rotulo, tipo: 'pct', reducao: 10, nota: alvo.i.nota })

      const [{ id: V }] = await tx.execute<{ id: string }>(sql`
        INSERT INTO budget_versions (organization_id, name, fiscal_year, status)
        VALUES (${QUICK}::uuid, 'TESTE mesa→orçamento', 2027, 'rascunho') RETURNING id::text AS id`)
      const [{ id: ARQ }] = await tx.execute<{ id: string }>(sql`
        INSERT INTO budget_versions (organization_id, name, fiscal_year, status)
        VALUES (${QUICK}::uuid, 'TESTE arquivada', 2027, 'arquivado') RETURNING id::text AS id`)
      const [outra] = await tx.execute<{ id: string }>(sql`
        SELECT o.id::text AS id FROM organizations o WHERE o.id <> ${QUICK}::uuid LIMIT 1`)
      const [{ id: VOUTRA }] = await tx.execute<{ id: string }>(sql`
        INSERT INTO budget_versions (organization_id, name, fiscal_year, status)
        VALUES (${outra.id}::uuid, 'TESTE outra org', 2027, 'rascunho') RETURNING id::text AS id`)
      const [natOutra] = await tx.execute<{ id: string }>(sql`
        SELECT id::text AS id FROM categories WHERE organization_id = ${outra.id}::uuid AND parent_id IS NOT NULL LIMIT 1`)

      const opcoes = await lerOpcoesDeEnvio(tx, QUICK)
      t(opcoes.versoes.some((v) => v.id === V) && !opcoes.versoes.some((v) => v.id === ARQ), 'opções: versão aberta aparece, arquivada não')
      t(opcoes.naturezas.length > 0, `opções: ${opcoes.naturezas.length} naturezas de despesa ativas`)

      console.log('\n4. Prévia')
      const env = { chave, versionId: V, modo: 'completo' as const, formato: 'media' as const, mesInicio: 1, naturezaSemDestinoId: null, periodo: PERIODO }
      const pv = await preverEnvio(tx, QUICK, env, HOJE)
      if ('error' in pv) { t(false, `prévia: ${pv.error}`); throw new Reverter() }
      const depois = aplicarReducao(alvo.antes, 'pct', 10).depois
      t(Math.abs((pv.plano.referencia?.depois ?? -1) - depois) < 1e-6, `prévia: "depois" = o da mesa (${depois.toFixed(2)})`)
      const semDestinoTotal = soma(pv.plano.semDestino.map((s) => s.totalCentavos))
      t(pv.plano.totalCentavos + semDestinoTotal === 12 * Math.round(depois * 100), 'séries + sem destino = 12 × o mensal depois, ao centavo')
      t(pv.modoSugerido === 'completo' && pv.jaOrcadoCentavos === 0, 'versão vazia: sugere gasto completo')
      t(pv.seriesExistentes === 0, 'nada a substituir ainda')

      console.log('\n5. Gravação')
      const esperado = { totalCentavos: pv.plano.totalCentavos, series: pv.plano.series.length }
      const r1 = await aplicarEnvio(tx, QUICK, USER, env, esperado, HOJE)
      if ('error' in r1) { t(false, `gravar: ${r1.error}`); throw new Reverter() }
      const [g1] = await tx.execute<{ s: number; e: number; c: string; src: string; dir: string; ch: string }>(sql`
        SELECT count(DISTINCT s.id)::int AS s, count(e.id)::int AS e, round(sum(e.amount) * 100)::text AS c,
               min(s.source) AS src, min(s.direction) AS dir, min(s.metadata->'fornecedor'->>'chave') AS ch
          FROM budget_series s LEFT JOIN budget_entries e ON e.series_id = s.id WHERE s.version_id = ${V}::uuid`)
      t(g1.s === r1.series && g1.e === r1.ocorrencias, `${g1.s} série(s), ${g1.e} ocorrência(s) gravadas`)
      t(Number(g1.c) === pv.plano.totalCentavos, 'a soma das ocorrências = o total da prévia, ao centavo')
      t(g1.src === 'fornecedor' && g1.dir === 'outflow' && g1.ch === chave, 'origem fornecedor, saída, chave no metadata')

      // série manual e série "folha" na mesma versão, que o reenvio não pode tocar
      const nat = pv.plano.series[0].categoryId
      const [{ id: MANUAL }] = await tx.execute<{ id: string }>(sql`
        INSERT INTO budget_series (organization_id, version_id, description, direction, category_id, start_month, occurrences, amount_mode, base_amount, source)
        VALUES (${QUICK}::uuid, ${V}::uuid, 'TESTE manual', 'outflow', ${nat}::uuid, '2027-01-01', 12, 'fixo', 5000, 'manual') RETURNING id::text AS id`)
      await tx.execute(sql`
        INSERT INTO budget_entries (organization_id, version_id, series_id, sequence, description, direction, category_id, competence_date, cash_date, amount)
        SELECT ${QUICK}::uuid, ${V}::uuid, ${MANUAL}::uuid, g, 'TESTE manual', 'outflow', ${nat}::uuid,
               make_date(2027, g, 1), make_date(2027, g, 1), 5000 FROM generate_series(1, 12) g`)
      const [{ id: FOLHA }] = await tx.execute<{ id: string }>(sql`
        INSERT INTO budget_series (organization_id, version_id, description, direction, category_id, start_month, occurrences, amount_mode, base_amount, source)
        VALUES (${QUICK}::uuid, ${V}::uuid, 'TESTE folha', 'outflow', ${nat}::uuid, '2027-01-01', 1, 'fixo', 1, 'folha') RETURNING id::text AS id`)

      const r2 = await aplicarEnvio(tx, QUICK, USER, env, esperado, HOJE)
      t(!('error' in r2) && r2.substituidas === r1.series, 'levar de novo substitui as séries do fornecedor')
      const [g2] = await tx.execute<{ s: number; m: number; f: number }>(sql`
        SELECT count(*) FILTER (WHERE source = 'fornecedor')::int AS s,
               count(*) FILTER (WHERE id = ${MANUAL}::uuid)::int AS m,
               count(*) FILTER (WHERE id = ${FOLHA}::uuid)::int AS f
          FROM budget_series WHERE version_id = ${V}::uuid`)
      t(g2.s === r1.series, 'levar duas vezes não duplica')
      t(g2.m === 1 && g2.f === 1, 'série manual e da folha intactas')

      console.log('\n6. Contagem dupla: a sugestão e o modo economia')
      const pv2 = await preverEnvio(tx, QUICK, { ...env, modo: 'economia' }, HOJE)
      if ('error' in pv2) { t(false, `prévia economia: ${pv2.error}`); throw new Reverter() }
      t(pv2.jaOrcadoPorNatureza[nat] === 6000000 && pv2.modoSugerido === 'economia', 'com 60.000 orçados à mão na natureza: sugere "só a economia" (o próprio fornecedor não conta)')
      const antesRows = await fetchBudgetRows(tx, { organizationId: QUICK, versionId: V, regime: 'competencia', from: '2027-01-01', to: '2027-12-31' })
      const r3 = await aplicarEnvio(tx, QUICK, USER, { ...env, modo: 'economia' }, { totalCentavos: pv2.plano.totalCentavos, series: pv2.plano.series.length }, HOJE)
      if ('error' in r3) { t(false, `economia: ${r3.error}`); throw new Reverter() }
      t(true, 'grava no modo economia')
      const [g3] = await tx.execute<{ dir: string; d: string }>(sql`
        SELECT min(direction) AS dir, min(description) AS d FROM budget_series WHERE version_id = ${V}::uuid AND source = 'fornecedor'`)
      t(g3.dir === 'inflow' && g3.d.startsWith('Economia negociada'), 'economia entra como redutor (entrada), "Economia negociada — …"')
      const depoisRows = await fetchBudgetRows(tx, { organizationId: QUICK, versionId: V, regime: 'competencia', from: '2027-01-01', to: '2027-12-31' })
      const doAno = (rows: typeof antesRows) => soma(rows.filter((r) => r.categoryId === nat).map((r) => Math.round(r.orcado * 100)))
      const econNat = pv2.plano.series.find((s) => s.categoryId === nat)!.totalCentavos
      const completoNat = pv.plano.series.find((s) => s.categoryId === nat)!.totalCentavos
      t(doAno(depoisRows) === doAno(antesRows) + completoNat + econNat, 'na leitura do orçado (DRE / Orçado × Realizado) a economia abate o gasto da natureza')

      console.log('\n7. Recusas')
      t('error' in (await aplicarEnvio(tx, QUICK, USER, env, { totalCentavos: esperado.totalCentavos + 1, series: esperado.series }, HOJE)), 'prévia velha (total diferente): recusa')
      const [g4] = await tx.execute<{ dir: string }>(sql`SELECT min(direction) AS dir FROM budget_series WHERE version_id = ${V}::uuid AND source = 'fornecedor'`)
      t(g4.dir === 'inflow', '... e não muda nada')
      t('error' in (await preverEnvio(tx, QUICK, { ...env, versionId: ARQ }, HOJE)), 'versão arquivada: recusa')
      t('error' in (await preverEnvio(tx, QUICK, { ...env, versionId: VOUTRA }, HOJE)), 'versão de outra organização: recusa')
      t('error' in (await preverEnvio(tx, QUICK, { ...env, chave: 'D:nao esta na mesa' }, HOJE)), 'fornecedor fora da mesa: recusa')
      t('error' in (await preverEnvio(tx, QUICK, { ...env, naturezaSemDestinoId: natOutra?.id ?? '00000000-0000-0000-0000-000000000001' }, HOJE)), 'natureza de outra organização: recusa')
      await salvarItemMesa(tx, QUICK, USER, { chave, rotulo: alvo.i.rotulo, tipo: 'pct', reducao: 0, nota: '' })
      t('error' in (await preverEnvio(tx, QUICK, { ...env, modo: 'economia' }, HOJE)), 'economia com redução zero: recusa')

      console.log('\n8. Só leitura no orçamento')
      const [sf] = await tx.execute<{ id: string }>(sql`SELECT id::text AS id FROM budget_series WHERE version_id = ${V}::uuid AND source = 'fornecedor' LIMIT 1`)
      t(await recusaSeOrigemTravada(tx, QUICK, sf.id) === RECUSA_FORNECEDOR, 'série do fornecedor → recusa com o motivo')
      t(await recusaSeOrigemTravada(tx, QUICK, MANUAL) === null, 'série manual → livre')
      t(await recusaSeOrigemTravada(tx, outra.id, sf.id) === null, 'não enxerga série de outra organização')
      const [serieRow] = await tx.select().from((await import('@/db/schema')).budgetSeries).where(sql`id = ${sf.id}::uuid`)
      const del = await applySeriesDelete(tx, { series: serieRow, entries: [], scope: 'todas' })
      t('error' in del && del.error === RECUSA_FORNECEDOR, 'excluir pela tela do orçamento: recusado')

      console.log('\n9. Selo na mesa')
      const envios = await lerEnviosRegistrados(tx, QUICK, await lerMesa(tx, QUICK))
      const meu = envios.find((e) => e.chave === chave && e.versionId === V)
      t(!!meu && meu.modo === 'economia' && meu.totalCentavos === pv2.plano.totalCentavos, 'o selo lista a versão, o modo e o total')
      t(!!meu && meu.reducao === 10 && envioDesatualizado(meu, { tipo: 'pct', reducao: 0 }), 'a mesa mudou (10% → 0) depois do envio: desatualizado')
      t(!envios.some((e) => e.versionId === ARQ), 'versão arquivada não entra no selo')

      console.log('\n10. Duplicar a versão preserva a origem')
      const dup = await applyDuplicateVersion(tx, { organizationId: QUICK, sourceId: V, name: 'TESTE duplicada', fiscalYear: 2028, description: null, isActive: false, userId: USER, delta: 1 })
      const [g5] = await tx.execute<{ n: number; ch: string }>(sql`
        SELECT count(*)::int AS n, min(metadata->'fornecedor'->>'chave') AS ch FROM budget_series WHERE version_id = ${dup.versionId}::uuid AND source = 'fornecedor'`)
      t(g5.n === r3.series && g5.ch === chave, 'a cópia mantém source fornecedor e a chave (reenviar à cópia substitui, não dobra)')

      console.log('\n11. Tirar do orçamento / da mesa')
      const tm = await tirarDaMesa(tx, QUICK, USER, chave)
      t('error' in tm && /orçamento/.test(tm.error), 'tirar da mesa com o fornecedor no orçamento: recusa nomeando as versões')
      const rm = await removerDoOrcamento(tx, QUICK, USER, chave, V)
      t(!('error' in rm) && rm.removidas === r3.series, 'tirar do orçamento apaga só as séries do fornecedor')
      t('error' in (await removerDoOrcamento(tx, QUICK, USER, chave, V)), 'tirar de novo: recusa')
      await removerDoOrcamento(tx, QUICK, USER, chave, dup.versionId)
      t(!('error' in (await tirarDaMesa(tx, QUICK, USER, chave))), 'fora do orçamento, sai da mesa')
      const [ev] = await tx.execute<{ l: number; tt: number }>(sql`
        SELECT count(*) FILTER (WHERE type = 'fornecedores.levado_ao_orcamento')::int AS l,
               count(*) FILTER (WHERE type = 'fornecedores.tirado_do_orcamento')::int AS tt
          FROM agent_events WHERE organization_id = ${QUICK}::uuid AND created_at >= now() - interval '1 hour'
           AND payload->>'userId' = ${USER}`)
      t(ev.l === 3 && ev.tt === 2, 'cada envio e cada retirada registrados em agent_events')

      console.log('\n12. A volta (0038_down)')
      // uma série fornecedor de volta, para a reversa ter o que apagar
      await tx.execute(sql`
        INSERT INTO budget_series (organization_id, version_id, description, direction, category_id, start_month, occurrences, amount_mode, base_amount, source)
        VALUES (${QUICK}::uuid, ${V}::uuid, 'TESTE', 'outflow', ${nat}::uuid, '2027-01-01', 1, 'fixo', 1, 'fornecedor')`)
      await tx.execute(sql.raw(VOLTA))
      const [vv] = await tx.execute<{ n: number; def: string }>(sql`
        SELECT (SELECT count(*)::int FROM budget_series WHERE source = 'fornecedor') AS n,
               (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'budget_series_source_chk') AS def`)
      t(vv.n === 0 && !/'fornecedor'/.test(vv.def) && /'folha'/.test(vv.def), 'reversa: séries fornecedor apagadas, CHECK antigo de volta')
      await tx.execute(sql.raw(VOLTA))
      t(true, 'a reversa é idempotente')

      throw new Reverter()
    })
  } catch (e) {
    if (!(e instanceof Reverter)) throw e
  }
  console.log('\n(ROLLBACK: nada persistiu)')
}

async function main() {
  puras()
  if (!process.argv.includes('--so-puras')) await noBanco()
  console.log(`\n${ok} OK, ${falhas} falha(s)`)
  process.exit(falhas ? 1 : 0)
}

main().catch((e) => { console.error(e); process.exit(1) })
