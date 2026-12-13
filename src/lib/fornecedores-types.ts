// Análise de fornecedores — o que é puro e vai ao navegador: tipos, a curva ABC,
// o cálculo da mesa de negociação e os Zod de entrada. Sem `@/db` (o miolo que lê
// o banco mora em `fornecedores.ts`), pelo mesmo motivo de `budget-types.ts`.
// Ver Decisão 33.

import { z } from 'zod'
import { normalizarDescricao } from '@/lib/descricao-normalizada'
import { applyProportion } from '@/lib/allocation-math'

/** Uma saída do período, já com o fornecedor consolidado. Rateio desconsiderado: valor inteiro. */
export interface LancamentoFornecedor {
  id: string
  data: string          // YYYY-MM-DD (competência)
  mes: string           // YYYY-MM
  /** 'Despesas' entra na curva; os outros grupos ficam "fora da curva". */
  grupo: string
  chave: string         // 'C:<contato>' | 'G:<agrupamento>' | 'J:<cnpj>' | 'D:<descrição normalizada>'
  fornecedor: string
  identificacao: string
  valor: number
  naturezaPai: string
  /** A Natureza Filho (id), ou null sem natureza. Num rateado, a da parte de maior valor. */
  naturezaId: string | null
  natureza: string
  rateado: boolean
  conta: string
  descricao: string
  costCenterId: string | null
  businessUnitId: string | null
  legalEntityId: string | null
  contactId: string | null
}

/** Os cortes da curva ABC, decididos por Julio em 24/nov: 70 / 20 / 10. */
export const CORTE_A = 0.7
export const CORTE_B = 0.9
export type Classe = 'A' | 'B' | 'C'

/**
 * A classe é decidida pelo acumulado ANTES do item: o fornecedor que atravessa os
 * 70% ainda é A. Assim a classe A nunca fica vazia e o primeiro item é sempre A.
 */
export function classeAbc(acumuladoAntes: number): Classe {
  return acumuladoAntes < CORTE_A ? 'A' : acumuladoAntes < CORTE_B ? 'B' : 'C'
}

export interface LinhaAbc {
  rank: number
  chave: string
  fornecedor: string
  classe: Classe
  valor: number
  pct: number
  pctAcumulado: number
  lancamentos: number
  porMes: Record<string, number>
  naturezaPrincipal: string
}

/** A curva por fornecedor sobre as linhas de Despesas recebidas. */
export function curvaAbc(lancs: LancamentoFornecedor[]): LinhaAbc[] {
  const m = new Map<string, { chave: string; fornecedor: string; valor: number; n: number; porMes: Record<string, number>; nat: Map<string, number> }>()
  let total = 0
  for (const l of lancs) {
    const e = m.get(l.chave) ?? { chave: l.chave, fornecedor: l.fornecedor, valor: 0, n: 0, porMes: {} as Record<string, number>, nat: new Map<string, number>() }
    e.valor += l.valor; e.n++; total += l.valor
    e.porMes[l.mes] = (e.porMes[l.mes] ?? 0) + l.valor
    const nk = `${l.naturezaPai} › ${l.natureza}`
    e.nat.set(nk, (e.nat.get(nk) ?? 0) + l.valor)
    m.set(l.chave, e)
  }
  let acc = 0
  return Array.from(m.values()).sort((a, b) => b.valor - a.valor || a.fornecedor.localeCompare(b.fornecedor)).map((e, i) => {
    const antes = total ? acc / total : 0
    acc += e.valor
    return {
      rank: i + 1, chave: e.chave, fornecedor: e.fornecedor, classe: classeAbc(antes),
      valor: e.valor, pct: total ? e.valor / total : 0, pctAcumulado: total ? acc / total : 0,
      lancamentos: e.n, porMes: e.porMes,
      naturezaPrincipal: Array.from(e.nat).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
    }
  })
}

// ── a mesa ────────────────────────────────────────────────────────────────────

export interface ItemMesa {
  chave: string
  rotulo: string
  tipo: 'pct' | 'valor'
  reducao: number
  nota: string
  updatedAt: string
}

/**
 * Os meses-base do "antes": os 3 últimos meses COMPLETOS até o fim do período. O
 * mês de `ate` só conta se `ate` for o último dia dele E ele já tiver acabado
 * (`hoje` depois dele). Comparar um mês pela metade com meses inteiros é o falso
 * positivo que o relatório de 26/ago (R5) achou no dashboard.
 */
export function mesesBase(ate: string, hoje: string, n = 3): string[] {
  const [a, m, d] = ate.split('-').map(Number)
  const ultimoDia = new Date(Date.UTC(a, m, 0)).getUTCDate()
  const completo = d === ultimoDia && hoje.slice(0, 7) > ate.slice(0, 7)
  let ano = a, mes = completo ? m : m - 1
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    if (mes < 1) { mes += 12; ano-- }
    out.unshift(`${ano}-${String(mes).padStart(2, '0')}`)
    mes--
  }
  return out
}

/** A média mensal de um fornecedor sobre os meses-base (mês sem gasto conta como zero). */
export function mediaMensal(porMes: Record<string, number>, base: string[]): number {
  if (!base.length) return 0
  return base.reduce((s, m) => s + (porMes[m] ?? 0), 0) / base.length
}

/** O "depois" de uma negociação. Em R$, a redução não passa do próprio gasto. */
export function aplicarReducao(antes: number, tipo: 'pct' | 'valor', reducao: number) {
  const r = Math.max(0, Number(reducao) || 0)
  const economia = tipo === 'valor' ? Math.min(r, antes) : antes * Math.min(r, 100) / 100
  return { depois: antes - economia, economiaMensal: economia, economiaAnual: economia * 12 }
}

// ── entradas ──────────────────────────────────────────────────────────────────

export const itemMesaSchema = z.object({
  chave: z.string().trim().min(3).max(300),
  rotulo: z.string().trim().min(1).max(300),
  tipo: z.enum(['pct', 'valor']).default('pct'),
  reducao: z.number().min(0).max(1e12).default(0),
  nota: z.string().max(1000).default(''),
}).refine((v) => v.tipo !== 'pct' || v.reducao <= 100, { message: 'Redução em % vai de 0 a 100.', path: ['reducao'] })
export type ItemMesaInput = z.input<typeof itemMesaSchema>

export const agrupamentoSchema = z.object({
  nome: z.string().trim().min(1, 'Dê um nome ao agrupamento.').max(120),
  padrao: z.string().max(200).transform((s) => normalizarDescricao(s) ?? '')
    .refine((s) => s.length >= 3, 'O trecho precisa ter ao menos 3 letras.'),
  naturezaPaiId: z.string().uuid().nullable().default(null),
  contactId: z.string().uuid().nullable().default(null),
  sobrepoeContato: z.boolean().default(false),
  isActive: z.boolean().default(true),
})
export type AgrupamentoInput = z.input<typeof agrupamentoSchema>

export interface Agrupamento {
  id: string
  nome: string
  padrao: string
  naturezaPaiId: string | null
  contactId: string | null
  /** Casa mesmo quando o lançamento já tem contato. */
  sobrepoeContato: boolean
  ordem: number
  isActive: boolean
}

// ── da mesa para o orçamento (Decisão 34) ─────────────────────────────────────
//
// O botão "Levar ao orçamento" grava o fornecedor numa versão de orçamento com a
// redução negociada. O cálculo é PURO e mora aqui para a prévia e a gravação
// saírem da mesma conta — e da mesma `mediaMensal`/`aplicarReducao` que a mesa
// mostra na linha. Calcular por outro caminho faria a prévia discordar da linha.

/**
 * `economia`: uma série REDUTORA (entrada) na natureza do fornecedor, com o valor
 * economizado — para quando a versão já orça esse gasto (copiado do realizado ou
 * digitado) e somar o fornecedor inteiro o contaria duas vezes.
 * `completo`: o fornecedor entra com o gasto DEPOIS da redução, como saída.
 */
export const MODOS_ENVIO = ['economia', 'completo'] as const
export type ModoEnvio = (typeof MODOS_ENVIO)[number]
export const ROTULO_MODO: Record<ModoEnvio, string> = {
  economia: 'Só a economia',
  completo: 'Gasto completo',
}

/**
 * `media`: a média mensal dos meses-base (o "antes" da mesa) em todos os meses.
 * `mes_a_mes`: o gasto de cada mês do ano anterior ao exercício, com a redução —
 * para fornecedor sazonal.
 */
export const FORMATOS_ENVIO = ['media', 'mes_a_mes'] as const
export type FormatoEnvio = (typeof FORMATOS_ENVIO)[number]
export const ROTULO_FORMATO: Record<FormatoEnvio, string> = {
  media: 'Média mensal',
  mes_a_mes: 'Mês a mês do ano anterior',
}

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/

export const envioSchema = z.object({
  chave: z.string().trim().min(3).max(300),
  versionId: z.string().uuid('Escolha uma versão de orçamento.'),
  modo: z.enum(MODOS_ENVIO),
  formato: z.enum(FORMATOS_ENVIO).default('media'),
  /** 1 = janeiro. O orçamento do fornecedor começa nesse mês do exercício. */
  mesInicio: z.number().int().min(1).max(12).default(1),
  /** Para onde vai a parte do gasto sem natureza (ou em natureza inativa). Nulo = fica de fora. */
  naturezaSemDestinoId: z.string().uuid().nullable().default(null),
  /** O período da tela: os meses-base saem dele, como na mesa. */
  periodo: z.object({ de: z.string().regex(DATA_ISO), ate: z.string().regex(DATA_ISO) }),
})
export type EnvioInput = z.input<typeof envioSchema>
export type Envio = z.output<typeof envioSchema>

export interface SerieDeEnvio {
  categoryId: string
  natureza: string
  /** Centavos por mês, de `mesInicio` a dezembro (um por mês, zero incluído). */
  centavos: number[]
  totalCentavos: number
}

export interface PlanoDeEnvio {
  /** Os meses do exercício cobertos, YYYY-MM. */
  meses: string[]
  series: SerieDeEnvio[]
  /** O que fica de fora por não ter destino: sem natureza, ou natureza inativa. */
  semDestino: { motivo: string; totalCentavos: number }[]
  totalCentavos: number
  /** O que se mostra ao lado: no formato média, o "antes/depois" da mesa. */
  referencia: { meses: string[]; antes: number; depois: number; economiaMensal: number } | null
}

/**
 * O plano do envio, puro.
 *
 * `lancamentos`: as Despesas DESTE fornecedor — no formato média, as do período da
 * tela (as mesmas que a mesa lê); no mês a mês, as do ano anterior ao exercício.
 * `naturezasAtivas`: id → nome das Naturezas Filho ativas da organização; o gasto em
 * natureza fora dela não tem destino (a série exige natureza ativa).
 *
 * Cada mês: o total do mês de referência, a redução aplicada por `aplicarReducao`,
 * o resultado em centavos e a divisão pela proporção do gasto de cada natureza no
 * mesmo período, pelo maior resto — a soma das séries fecha o mês ao centavo.
 */
export function planejarEnvio(args: {
  lancamentos: LancamentoFornecedor[]
  item: { tipo: 'pct' | 'valor'; reducao: number }
  modo: ModoEnvio
  formato: FormatoEnvio
  fiscalYear: number
  mesInicio: number
  base: string[]
  naturezasAtivas: Map<string, string>
  naturezaSemDestinoId: string | null
}): PlanoDeEnvio {
  const { lancamentos, item, modo, formato, fiscalYear, mesInicio, base, naturezasAtivas, naturezaSemDestinoId } = args
  const meses = Array.from({ length: 13 - mesInicio }, (_, i) => `${fiscalYear}-${String(mesInicio + i).padStart(2, '0')}`)

  // O destino de cada lançamento: a própria natureza, se ativa; senão a escolhida
  // para o "sem destino"; senão nenhum (vai para `semDestino` com o motivo).
  const destino = (l: LancamentoFornecedor): { id: string } | { motivo: string } => {
    if (l.naturezaId && naturezasAtivas.has(l.naturezaId)) return { id: l.naturezaId }
    if (naturezaSemDestinoId && naturezasAtivas.has(naturezaSemDestinoId)) return { id: naturezaSemDestinoId }
    return { motivo: l.naturezaId ? `Natureza inativa: ${l.natureza}` : 'Sem natureza' }
  }

  /** Pesos (centavos de gasto) por destino, nos meses dados. */
  const pesosEm = (mesesRef: string[]) => {
    const ref = new Set(mesesRef)
    const pesos = new Map<string, number>()   // 'N:<id>' | 'X:<motivo>'
    let total = 0
    for (const l of lancamentos) {
      if (!ref.has(l.mes)) continue
      const d = destino(l)
      const k = 'id' in d ? 'N:' + d.id : 'X:' + d.motivo
      const c = Math.round(l.valor * 100)
      pesos.set(k, (pesos.get(k) ?? 0) + c)
      total += c
    }
    return { pesos, total }
  }

  const porDestino = new Map<string, number[]>()
  const acumular = (k: string, i: number, c: number) => {
    const v = porDestino.get(k) ?? meses.map(() => 0)
    v[i] += c
    porDestino.set(k, v)
  }
  const escolher = (r: ReturnType<typeof aplicarReducao>) => (modo === 'completo' ? r.depois : r.economiaMensal)

  let referencia: PlanoDeEnvio['referencia'] = null
  if (formato === 'media') {
    const porMes: Record<string, number> = {}
    for (const l of lancamentos) porMes[l.mes] = (porMes[l.mes] ?? 0) + l.valor
    const antes = mediaMensal(porMes, base)
    const r = aplicarReducao(antes, item.tipo, item.reducao)
    referencia = { meses: base, antes, depois: r.depois, economiaMensal: r.economiaMensal }
    const alvo = Math.round(escolher(r) * 100)
    const { pesos } = pesosEm(base)
    const chaves = Array.from(pesos.keys())
    const partes = applyProportion(alvo, chaves.map((k) => pesos.get(k)!))
    meses.forEach((_, i) => chaves.forEach((k, j) => acumular(k, i, partes[j])))
  } else {
    meses.forEach((m, i) => {
      const ref = `${fiscalYear - 1}-${m.slice(5, 7)}`
      const { pesos, total } = pesosEm([ref])
      if (total <= 0) return
      const alvo = Math.round(escolher(aplicarReducao(total / 100, item.tipo, item.reducao)) * 100)
      const chaves = Array.from(pesos.keys())
      const partes = applyProportion(alvo, chaves.map((k) => pesos.get(k)!))
      chaves.forEach((k, j) => acumular(k, i, partes[j]))
    })
  }

  const series: SerieDeEnvio[] = []
  const semDestino: PlanoDeEnvio['semDestino'] = []
  for (const [k, centavos] of Array.from(porDestino)) {
    const totalCentavos = centavos.reduce((a, b) => a + b, 0)
    if (totalCentavos <= 0) continue
    if (k.startsWith('N:')) {
      const id = k.slice(2)
      series.push({ categoryId: id, natureza: naturezasAtivas.get(id) ?? '', centavos, totalCentavos })
    } else {
      semDestino.push({ motivo: k.slice(2), totalCentavos })
    }
  }
  series.sort((a, b) => b.totalCentavos - a.totalCentavos || a.natureza.localeCompare(b.natureza))
  return {
    meses, series, semDestino,
    totalCentavos: series.reduce((s, x) => s + x.totalCentavos, 0),
    referencia,
  }
}

/** A descrição das séries gravadas — a mesma nas duas pontas (gravação e selo). */
export function descricaoDoEnvio(rotulo: string, modo: ModoEnvio): string {
  const r = rotulo.replace(/^~\s*/, '').trim()
  return (modo === 'economia' ? `Economia negociada — ${r}` : `${r} (negociado)`).slice(0, 200)
}

/** O que fica gravado em `budget_series.metadata.fornecedor`. */
export interface MetadataFornecedor {
  chave: string
  rotulo: string
  tipo: 'pct' | 'valor'
  reducao: number
  modo: ModoEnvio
  formato: FormatoEnvio
  mesInicio: number
  mesesBase: string[]
  enviadoEm: string
  userId: string
}

/** Onde um fornecedor da mesa já está orçado: o selo da linha. */
export interface EnvioRegistrado {
  chave: string
  versionId: string
  versao: string
  fiscalYear: number
  modo: ModoEnvio
  formato: FormatoEnvio
  totalCentavos: number
  enviadoEm: string
  /** A negociação como estava no envio. */
  tipo: 'pct' | 'valor'
  reducao: number
}

/**
 * A negociação na mesa mudou depois do envio? Compara tipo e redução, e não as
 * datas: editar só a observação não muda o número e não deve acender o aviso.
 * Calculado na tela, contra a mesa como está agora (ela muda sem recarregar).
 */
export function envioDesatualizado(e: Pick<EnvioRegistrado, 'tipo' | 'reducao'>, item: Pick<ItemMesa, 'tipo' | 'reducao'>): boolean {
  return e.tipo !== item.tipo || e.reducao !== item.reducao
}
