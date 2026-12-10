// Da mesa de negociação para o orçamento — o miolo que lê e grava. Fora de
// `'use server'` para ser exercitável por script (scripts/verify-mesa-orcamento.ts).
// Ver Decisão 34.
//
// O fornecedor vira séries de orçamento com source = 'fornecedor', uma por
// natureza, e a identidade dele (a chave de texto da Decisão 33) em
// `metadata.fornecedor`. Reenviar SUBSTITUI só as séries daquele fornecedor naquela
// versão — o mesmo modelo da folha (Decisão 32). As séries ficam só leitura no
// orçamento (`recusaSeOrigemTravada`): editar é na mesa, e o reenvio as refaz.
//
// Duas regras que valem para o arquivo inteiro:
// 1. NENHUM id vindo da tela é confiado sozinho: a chave precisa estar na mesa DESTA
//    organização, a versão também, a natureza escolhida também, o contato também.
// 2. Prévia e gravação passam pelo MESMO `calcularEnvio`; a gravação recalcula e
//    recusa se o resultado divergir do que a pessoa viu.

import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { agentEvents, budgetEntries, budgetSeries } from '@/db/schema'
import { expandSeries } from '@/lib/budget-recurrence'
import { money } from '@/lib/budget-scope'
import { dataEmBrasilia } from '@/lib/pluggy-sync'
import { lerMesa, lerSaidasPorFornecedor, TIPOS_DESPESA } from '@/lib/fornecedores'
import {
  descricaoDoEnvio, envioSchema, mesesBase, planejarEnvio,
  type EnvioInput, type EnvioRegistrado, type FormatoEnvio, type ItemMesa, type MetadataFornecedor,
  type ModoEnvio, type PlanoDeEnvio,
} from '@/lib/fornecedores-types'

type Exec = Pick<typeof db, 'select' | 'insert' | 'update' | 'delete' | 'execute'>
type Erro = { error: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TIPOS_DESPESA_SQL = sql.raw(TIPOS_DESPESA.map((t) => `'${t}'`).join(', '))
const ARQUIVADA = 'Esta versão está arquivada e não pode ser alterada. Duplique-a para trabalhar em cima dela.'

export interface VersaoParaEnvio { id: string; nome: string; fiscalYear: number; status: string }
export interface NaturezaParaEnvio { id: string; rotulo: string }

/** O que a janela precisa antes da prévia: as versões não arquivadas e as naturezas de despesa ativas. */
export async function lerOpcoesDeEnvio(exec: Exec, organizationId: string): Promise<{ versoes: VersaoParaEnvio[]; naturezas: NaturezaParaEnvio[] }> {
  const versoes = await exec.execute<{ id: string; name: string; fiscal_year: number; status: string }>(sql`
    SELECT id::text AS id, name, fiscal_year, status FROM budget_versions
     WHERE organization_id = ${organizationId}::uuid AND status <> 'arquivado'
     ORDER BY fiscal_year DESC, name`)
  const naturezas = await exec.execute<{ id: string; code: string | null; name: string; pai: string }>(sql`
    SELECT c.id::text AS id, c.code, c.name, p.name AS pai FROM categories c
      JOIN categories p ON p.id = c.parent_id
     WHERE c.organization_id = ${organizationId}::uuid AND c.is_active AND c.type IN (${TIPOS_DESPESA_SQL})
     ORDER BY c.code NULLS LAST, c.name`)
  return {
    versoes: Array.from(versoes).map((v) => ({ id: v.id, nome: v.name, fiscalYear: Number(v.fiscal_year), status: v.status })),
    naturezas: Array.from(naturezas).map((n) => ({ id: n.id, rotulo: `${n.code ? n.code + ' – ' : ''}${n.name} (${n.pai})` })),
  }
}

export interface PreviaDeEnvio {
  plano: PlanoDeEnvio
  versao: { id: string; nome: string; fiscalYear: number }
  rotulo: string
  descricao: string
  modo: ModoEnvio
  formato: FormatoEnvio
  /** O que a versão já orça nas naturezas do plano, sem contar este fornecedor — em centavos de gasto. */
  jaOrcadoPorNatureza: Record<string, number>
  jaOrcadoCentavos: number
  /** Havendo orçado nessas naturezas, "só a economia"; senão, "gasto completo". */
  modoSugerido: ModoEnvio
  /** Quantas séries deste fornecedor a versão já tem — serão substituídas. */
  seriesExistentes: number
  avisos: string[]
}

interface Calculado extends PreviaDeEnvio {
  input: ReturnType<typeof envioSchema.parse>
  item: ItemMesa
  contactId: string | null
  base: string[]
}

/**
 * O cálculo comum da prévia e da gravação. `hoje` é injetável para o teste; na tela
 * é a data de Brasília, a mesma que a página usa para os meses-base da mesa.
 */
async function calcularEnvio(exec: Exec, organizationId: string, input: EnvioInput, hoje = dataEmBrasilia(new Date()), travar = false): Promise<Calculado | Erro> {
  const p = envioSchema.safeParse(input)
  if (!p.success) return { error: p.error.issues[0]?.message ?? 'Dados do envio inválidos.' }
  const v = p.data
  if (v.periodo.de > v.periodo.ate) return { error: 'Período inválido.' }

  const item = (await lerMesa(exec, organizationId)).find((i) => i.chave === v.chave)
  if (!item) return { error: 'Este fornecedor não está na mesa de negociação.' }

  // A versão travada até o fim da transação na gravação, para dois envios
  // simultâneos não se intercalarem (o mesmo cuidado da folha).
  const [versao] = await exec.execute<{ id: string; name: string; fiscal_year: number; status: string }>(sql`
    SELECT id::text AS id, name, fiscal_year, status FROM budget_versions
     WHERE id = ${v.versionId}::uuid AND organization_id = ${organizationId}::uuid
     ${travar ? sql`FOR UPDATE` : sql``}`)
  if (!versao) return { error: 'Versão de orçamento não encontrada.' }
  if (versao.status === 'arquivado') return { error: ARQUIVADA }
  const fiscalYear = Number(versao.fiscal_year)

  const ativas = await exec.execute<{ id: string; name: string }>(sql`
    SELECT id::text AS id, name FROM categories
     WHERE organization_id = ${organizationId}::uuid AND parent_id IS NOT NULL AND is_active`)
  const naturezasAtivas = new Map(Array.from(ativas).map((c) => [c.id, c.name]))
  if (v.naturezaSemDestinoId && !naturezasAtivas.has(v.naturezaSemDestinoId)) {
    return { error: 'A natureza escolhida para o gasto sem natureza não existe ou está inativa.' }
  }

  // Formato média: o período da tela, como a mesa. Mês a mês: o ano anterior inteiro.
  const periodo = v.formato === 'media'
    ? v.periodo
    : { de: `${fiscalYear - 1}-01-01`, ate: `${fiscalYear - 1}-12-31` }
  const lancamentos = (await lerSaidasPorFornecedor(exec, organizationId, periodo))
    .filter((l) => l.grupo === 'Despesas' && l.chave === v.chave)
  const base = mesesBase(v.periodo.ate, hoje)

  const plano = planejarEnvio({
    lancamentos, item, modo: v.modo, formato: v.formato, fiscalYear, mesInicio: v.mesInicio, base,
    naturezasAtivas, naturezaSemDestinoId: v.naturezaSemDestinoId,
  })

  const avisos: string[] = []
  if (!plano.series.length) {
    if (v.modo === 'economia' && item.reducao <= 0) return { error: 'Nada a economizar: a redução negociada na mesa é zero.' }
    if (!lancamentos.length || (plano.referencia && plano.referencia.antes <= 0)) {
      return {
        error: v.formato === 'media'
          ? 'Este fornecedor não teve gasto nos meses-base da mesa. Ajuste o período ou use o formato mês a mês.'
          : `Este fornecedor não teve gasto em ${fiscalYear - 1}. Use o formato média mensal.`,
      }
    }
    if (plano.semDestino.length) {
      return { error: 'Todo o gasto deste fornecedor está sem natureza (ou em natureza inativa). Escolha uma natureza para ele.' }
    }
    return { error: 'O envio não geraria nenhum valor.' }
  }
  for (const s of plano.semDestino) {
    avisos.push(`${s.motivo}: ${fmt(s.totalCentavos)} no ano ficam fora do orçamento. Escolha uma natureza para incluí-los.`)
  }

  // O que a versão já orça nessas naturezas, fora as séries deste fornecedor.
  const ids = plano.series.map((s) => s.categoryId)
  const orcado = await exec.execute<{ category_id: string; c: string }>(sql`
    SELECT e.category_id::text AS category_id,
           round(sum(CASE WHEN e.direction = 'outflow' THEN e.amount ELSE -e.amount END) * 100)::text AS c
      FROM budget_entries e
      JOIN budget_series s ON s.id = e.series_id
     WHERE e.organization_id = ${organizationId}::uuid
       AND e.version_id = ${v.versionId}::uuid
       AND e.category_id IN (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})
       AND NOT (s.source = 'fornecedor' AND s.metadata->'fornecedor'->>'chave' = ${v.chave})
     GROUP BY e.category_id`)
  const jaOrcadoPorNatureza: Record<string, number> = {}
  for (const r of Array.from(orcado)) jaOrcadoPorNatureza[r.category_id] = Number(r.c)
  const jaOrcadoCentavos = Object.values(jaOrcadoPorNatureza).reduce((a, b) => a + b, 0)

  if (v.modo === 'economia') {
    for (const s of plano.series) {
      const ja = jaOrcadoPorNatureza[s.categoryId] ?? 0
      if (s.totalCentavos > ja) {
        avisos.push(`${s.natureza}: a economia (${fmt(s.totalCentavos)}) passa do que a versão orça nessa natureza (${fmt(ja)}). "Só a economia" serve para abater um gasto já orçado.`)
      }
    }
  } else if (jaOrcadoCentavos > 0) {
    avisos.push(`A versão já orça ${fmt(jaOrcadoCentavos)} nas naturezas deste fornecedor. Se esse valor já inclui o fornecedor, "Gasto completo" o conta duas vezes — use "Só a economia".`)
  }

  const [{ n }] = await exec.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM budget_series
     WHERE organization_id = ${organizationId}::uuid AND version_id = ${v.versionId}::uuid
       AND source = 'fornecedor' AND metadata->'fornecedor'->>'chave' = ${v.chave}`)

  // Só a chave de contato vira `contact_id` — e só se o contato é desta organização.
  let contactId: string | null = null
  const idContato = v.chave.startsWith('C:') ? v.chave.slice(2) : ''
  if (UUID.test(idContato)) {
    const [c] = await exec.execute<{ id: string }>(sql`
      SELECT id::text AS id FROM contacts WHERE id = ${idContato}::uuid AND organization_id = ${organizationId}::uuid`)
    contactId = c?.id ?? null
  }

  return {
    input: v, item, contactId, base, plano,
    versao: { id: versao.id, nome: versao.name, fiscalYear },
    rotulo: item.rotulo,
    descricao: descricaoDoEnvio(item.rotulo, v.modo),
    modo: v.modo, formato: v.formato,
    jaOrcadoPorNatureza, jaOrcadoCentavos,
    modoSugerido: jaOrcadoCentavos > 0 ? 'economia' : 'completo',
    seriesExistentes: Number(n),
    avisos,
  }
}

function fmt(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** O que "Levar ao orçamento" gravaria, sem gravar. */
export async function preverEnvio(exec: Exec, organizationId: string, input: EnvioInput, hoje?: string): Promise<PreviaDeEnvio | Erro> {
  const r = await calcularEnvio(exec, organizationId, input, hoje)
  if ('error' in r) return r
  const { input: _i, item: _it, contactId: _c, base: _b, ...previa } = r
  return previa
}

/** A impressão digital da prévia: o que a gravação confere antes de gravar. */
export interface EsperadoDoEnvio { totalCentavos: number; series: number }

/**
 * Apaga as séries deste fornecedor na versão e grava as novas, na transação do
 * chamador. Recalcula dentro do `tx` e recusa se o resultado divergir da prévia —
 * alguém mudou a negociação, ou entrou lançamento novo, entre a prévia e o clique.
 */
export async function aplicarEnvio(
  tx: Exec, organizationId: string, userId: string, input: EnvioInput, esperado: EsperadoDoEnvio, hoje?: string,
): Promise<{ series: number; ocorrencias: number; substituidas: number; totalCentavos: number } | Erro> {
  const r = await calcularEnvio(tx, organizationId, input, hoje, true)
  if ('error' in r) return r
  if (r.plano.totalCentavos !== esperado.totalCentavos || r.plano.series.length !== esperado.series) {
    return { error: 'Os números mudaram desde a prévia (a negociação ou os lançamentos foram alterados). Veja a prévia de novo antes de confirmar.' }
  }
  const v = r.input

  const apagadas = await tx.execute<{ id: string }>(sql`
    DELETE FROM budget_series
     WHERE organization_id = ${organizationId}::uuid AND version_id = ${v.versionId}::uuid
       AND source = 'fornecedor' AND metadata->'fornecedor'->>'chave' = ${v.chave}
    RETURNING id`)

  const meta: MetadataFornecedor = {
    chave: v.chave, rotulo: r.item.rotulo, tipo: r.item.tipo, reducao: r.item.reducao,
    modo: v.modo, formato: v.formato, mesInicio: v.mesInicio, mesesBase: r.base,
    enviadoEm: new Date().toISOString(), userId,
  }
  const reducaoTxt = r.item.tipo === 'pct' ? `${r.item.reducao.toLocaleString('pt-BR')}%` : `${fmt(Math.round(r.item.reducao * 100))}/mês`
  const notes = `Mesa de negociação: redução de ${reducaoTxt}, ${v.formato === 'media' ? 'sobre a média mensal' : `mês a mês de ${r.versao.fiscalYear - 1}`}.`
  const direction = v.modo === 'economia' ? 'inflow' : 'outflow'
  const startMonth = r.plano.meses[0]

  let ocorrencias = 0
  for (const s of r.plano.series) {
    const fixo = s.centavos.every((c) => c === s.centavos[0])
    const regra = {
      startMonth, occurrences: s.centavos.length, intervalMonths: 1, dayOfMonth: 1, cashLagDays: 0,
      amountMode: fixo ? ('fixo' as const) : ('sazonal' as const),
      baseAmount: fixo ? s.centavos[0] / 100 : null,
      totalAmount: null, adjustmentRate: null, adjustmentEvery: 1,
      seasonalAmounts: fixo ? null : s.centavos.map((c) => c / 100),
    }
    const id = randomUUID()
    await tx.insert(budgetSeries).values({
      id, organizationId, versionId: v.versionId, description: r.descricao, direction,
      categoryId: s.categoryId, costCenterId: null, businessUnitId: null, legalEntityId: null, contactId: r.contactId,
      startMonth: `${startMonth}-01`, occurrences: regra.occurrences, intervalMonths: 1, dayOfMonth: 1, cashLagDays: 0,
      amountMode: regra.amountMode,
      baseAmount: regra.baseAmount === null ? null : money(regra.baseAmount),
      totalAmount: null, adjustmentRate: null, adjustmentEvery: 1,
      seasonalAmounts: regra.seasonalAmounts,
      source: 'fornecedor', notes, createdByUserId: userId,
      metadata: { fornecedor: meta },
    })
    // As datas saem da mesma expansão da regra; o valor, dos centavos do plano.
    // Mês com zero não vira ocorrência (buracos na sequência são válidos).
    const datas = expandSeries(regra)
    const linhas = datas.flatMap((d, i) => (s.centavos[i] > 0 ? [{
      organizationId, versionId: v.versionId, seriesId: id, sequence: d.sequence,
      description: r.descricao, direction, categoryId: s.categoryId,
      costCenterId: null, businessUnitId: null, legalEntityId: null, contactId: r.contactId,
      competenceDate: d.competenceDate, cashDate: d.cashDate, amount: money(s.centavos[i] / 100),
    }] : []))
    if (linhas.length) await tx.insert(budgetEntries).values(linhas)
    ocorrencias += linhas.length
  }

  await tx.insert(agentEvents).values({
    organizationId, type: 'fornecedores.levado_ao_orcamento', entityType: 'budget_version', entityId: v.versionId,
    payload: {
      userId, chave: v.chave, rotulo: r.item.rotulo, modo: v.modo, formato: v.formato, mesInicio: v.mesInicio,
      tipo: r.item.tipo, reducao: r.item.reducao, series: r.plano.series.length, ocorrencias,
      totalCentavos: r.plano.totalCentavos, substituidas: apagadas.length,
      semDestino: r.plano.semDestino,
    },
  })
  return { series: r.plano.series.length, ocorrencias, substituidas: apagadas.length, totalCentavos: r.plano.totalCentavos }
}

/** Tira o fornecedor de uma versão: apaga as séries dele lá. As séries são só leitura no orçamento, então é aqui. */
export async function removerDoOrcamento(tx: Exec, organizationId: string, userId: string, chave: string, versionId: string): Promise<{ removidas: number } | Erro> {
  if (!UUID.test(versionId)) return { error: 'Versão de orçamento não encontrada.' }
  const [versao] = await tx.execute<{ status: string }>(sql`
    SELECT status FROM budget_versions
     WHERE id = ${versionId}::uuid AND organization_id = ${organizationId}::uuid FOR UPDATE`)
  if (!versao) return { error: 'Versão de orçamento não encontrada.' }
  if (versao.status === 'arquivado') return { error: ARQUIVADA }
  const apagadas = await tx.execute<{ id: string }>(sql`
    DELETE FROM budget_series
     WHERE organization_id = ${organizationId}::uuid AND version_id = ${versionId}::uuid
       AND source = 'fornecedor' AND metadata->'fornecedor'->>'chave' = ${chave}
    RETURNING id`)
  if (!apagadas.length) return { error: 'Este fornecedor já não está nessa versão do orçamento.' }
  await tx.insert(agentEvents).values({
    organizationId, type: 'fornecedores.tirado_do_orcamento', entityType: 'budget_version', entityId: versionId,
    payload: { userId, chave, series: apagadas.length },
  })
  return { removidas: apagadas.length }
}

/**
 * Onde cada fornecedor da mesa já está orçado — o selo da linha. O aviso de
 * desatualizado é calculado na tela (`envioDesatualizado`), contra a mesa atual.
 */
export async function lerEnviosRegistrados(exec: Exec, organizationId: string, mesa: ItemMesa[]): Promise<EnvioRegistrado[]> {
  if (!mesa.length) return []
  const rows = await exec.execute<{
    chave: string; version_id: string; name: string; fiscal_year: number
    modo: string; formato: string; tipo: string; reducao: string; enviado_em: string; c: string
  }>(sql`
    SELECT s.metadata->'fornecedor'->>'chave' AS chave, v.id::text AS version_id, v.name, v.fiscal_year,
           max(s.metadata->'fornecedor'->>'modo')      AS modo,
           max(s.metadata->'fornecedor'->>'formato')   AS formato,
           max(s.metadata->'fornecedor'->>'tipo')      AS tipo,
           max(s.metadata->'fornecedor'->>'reducao')   AS reducao,
           max(s.metadata->'fornecedor'->>'enviadoEm') AS enviado_em,
           coalesce(round(sum(e.amount) * 100), 0)::text AS c
      FROM budget_series s
      JOIN budget_versions v ON v.id = s.version_id
      LEFT JOIN budget_entries e ON e.series_id = s.id
     WHERE s.organization_id = ${organizationId}::uuid AND s.source = 'fornecedor' AND v.status <> 'arquivado'
     GROUP BY 1, v.id, v.name, v.fiscal_year
     ORDER BY v.fiscal_year DESC, v.name`)
  const porChave = new Map(mesa.map((i) => [i.chave, i]))
  return Array.from(rows).filter((r) => porChave.has(r.chave)).map((r) => {
    return {
      chave: r.chave, versionId: r.version_id, versao: r.name, fiscalYear: Number(r.fiscal_year),
      modo: r.modo === 'economia' ? 'economia' : 'completo',
      formato: r.formato === 'mes_a_mes' ? 'mes_a_mes' : 'media',
      totalCentavos: Number(r.c), enviadoEm: r.enviado_em,
      tipo: r.tipo === 'valor' ? 'valor' : 'pct', reducao: Number(r.reducao),
    }
  })
}
