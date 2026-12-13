/**
 * Importa a planilha "QUADRO DE PESSOAL QUICK - para orçamento.xlsx" para o QUADRO
 * de pessoal da versão Realista2027 (budget_people), pela mesma `salvarPessoa` da
 * tela. Antes, apaga as séries que a importação errada de 13/dez gravou direto no
 * Planejamento (metadata com 'quadro-pessoal-2026-12-13').
 *
 *   PERMITIR_BANCO_REMOTO=1 DATABASE_URL=<pooler> npx tsx --env-file=.env.local scripts/importar-quadro-quick.ts [--aplicar]
 *
 * Sem `--aplicar` roda numa transação revertida e só mostra o que faria.
 */
import { db } from '@/db'
import { sql } from 'drizzle-orm'
import * as XLSX from 'xlsx'
import { salvarPessoa } from '@/lib/payroll-write'
import type { PessoaInput, Vinculo } from '@/lib/payroll-types'

const ORG = '54358d88-bf7d-489b-b07b-aecfc031401d'
const VERSAO = '3a097dd7-6863-412b-afed-4a4b2d6cd3b1'
const USUARIO = '49f1b11d-7214-40fd-b693-5309f3c00d04'
const ARQUIVO = 'G:\\Meu Drive\\Consultoria MPE\\Quick\\QUADRO DE PESSOAL QUICK - para orçamento.xlsx'
const TAG_ERRADA = 'quadro-pessoal-2026-12-13'
const ANO = 2027
const APLICAR = process.argv.includes('--aplicar')
/** UJ da planilha → nome no cadastro. Vazio e "AB" decididos pelo Julio. */
const UJ_PADRAO = process.env.UJ_PADRAO ?? null
const UJ_AB = process.env.UJ_AB ?? null
const SO_NOME = process.env.SO_NOME ?? null
class Reverter extends Error {}

const norm = (s: unknown) => String(s ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()

function vinculo(v: string): Vinculo {
  const n = norm(v)
  if (n === 'CLT') return 'clt'
  if (n === 'PRO-LABORE') return 'pro_labore'
  if (n === 'ESTAGIO') return 'estagio'
  return 'pj'
}

function mesDeEntrada(serial: unknown): number {
  if (typeof serial !== 'number') return 1
  const d = XLSX.SSF.parse_date_code(serial)
  if (d.y < ANO) return 1
  if (d.y > ANO) return 13
  return d.m
}

async function main() {
  if (!process.env.PERMITIR_BANCO_REMOTO) { console.error('ABORTADO: defina PERMITIR_BANCO_REMOTO=1.'); process.exit(2) }

  const linhas = XLSX.utils.sheet_to_json<Record<string, unknown>>(XLSX.readFile(ARQUIVO).Sheets['Quadro de pessoal'], { defval: null })

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '3s'`)

      const ujs = await tx.execute<{ id: string; name: string }>(sql`SELECT id::text, name FROM legal_entities WHERE organization_id = ${ORG}::uuid AND is_active`)
      const ccs = await tx.execute<{ id: string; name: string }>(sql`SELECT id::text, name FROM cost_centers WHERE organization_id = ${ORG}::uuid`)
      const ues = await tx.execute<{ id: string; name: string }>(sql`SELECT id::text, name FROM business_units WHERE organization_id = ${ORG}::uuid`)
      const porNome = (rows: { id: string; name: string }[]) => new Map(rows.map(r => [norm(r.name), r.id]))
      const ujMap = porNome(ujs), ccMap = porNome(ccs), ueMap = porNome(ues)

      // 1. Apagar o que entrou errado no Planejamento.
      const apagadasE = await tx.execute(sql`DELETE FROM budget_entries WHERE series_id IN (SELECT id FROM budget_series WHERE version_id = ${VERSAO}::uuid AND organization_id = ${ORG}::uuid AND metadata::text LIKE ${'%' + TAG_ERRADA + '%'})`)
      const apagadasS = await tx.execute(sql`DELETE FROM budget_series WHERE version_id = ${VERSAO}::uuid AND organization_id = ${ORG}::uuid AND metadata::text LIKE ${'%' + TAG_ERRADA + '%'}`)
      console.log(`Planejamento: ${apagadasS.count} séries e ${apagadasE.count} ocorrências apagadas`)

      const [ja] = await tx.execute<{ n: number }>(sql`SELECT count(*)::int n FROM budget_people WHERE version_id = ${VERSAO}::uuid`)
      if (ja.n > 0 && !SO_NOME) throw new Error(`O quadro já tem ${ja.n} pessoas — abortado para não duplicar.`)

      const ignorados: string[] = []
      const avisos: string[] = []
      const porVinculo: Record<string, { n: number; total: number }> = {}
      let gravadas = 0

      for (const r of linhas) {
        const nome = String(r['Nome'] ?? '').trim()
        if (!nome || (SO_NOME && norm(nome) !== norm(SO_NOME))) continue
        const valor = Number(r['Valor base mensal (R$)']) || 0
        if (norm(r['CORTE S/N']) === 'S') { ignorados.push(`${nome}: CORTE=S`); continue }
        if (valor <= 0) { ignorados.push(`${nome}: sem valor`); continue }

        const v = vinculo(String(r['Vínculo'] ?? ''))
        const entrada = mesDeEntrada(r['Data de início'])
        if (entrada > 12) { ignorados.push(`${nome}: entra depois de ${ANO}`); continue }

        let ujNome = String(r['Unidade jurídica'] ?? '').trim()
        if (!ujNome) ujNome = UJ_PADRAO ?? ''
        if (norm(ujNome) === 'AB') ujNome = UJ_AB ?? ''
        const legalEntityId = ujNome ? ujMap.get(norm(ujNome)) ?? null : null
        if (ujNome && !legalEntityId) avisos.push(`${nome}: UJ "${ujNome}" não existe no cadastro`)

        const dep = String(r['Departamento'] ?? '').trim()
        const costCenterId = dep ? ccMap.get(norm(dep)) ?? null : null
        if (dep && !costCenterId) avisos.push(`${nome}: departamento "${dep}" sem centro de custo`)
        const uen = String(r['UEN'] ?? '').trim()
        const businessUnitId = uen ? ueMap.get(norm(uen)) ?? null : null
        if (uen && !businessUnitId) avisos.push(`${nome}: UEN "${uen}" não existe`)

        const conferir = String(r['Conferir'] ?? '').trim()
        const input: PessoaInput = {
          nome,
          vinculo: v,
          cargo: String(r['Cargo'] ?? '').trim() || null,
          legalEntityId,
          valorBase: Math.round(valor * 100) / 100,
          mesEntrada: entrada,
          aplicaDissidio: norm(r['Aplica dissídio']) === 'SIM',
          observacao: `Importado da planilha do quadro em 13/12/2026${conferir ? ` — conferir: ${conferir}` : ''}`,
          alocacoes: costCenterId || businessUnitId ? [{ costCenterId, businessUnitId, percentual: 100 }] : [],
        }

        const res = await salvarPessoa(tx as never, ORG, USUARIO, VERSAO, input)
        if ('error' in res) { avisos.push(`${nome} (${v}): RECUSADA — ${res.error}`); continue }
        gravadas++
        porVinculo[v] ??= { n: 0, total: 0 }
        porVinculo[v].n++
        porVinculo[v].total += valor
      }

      console.log(`\nPessoas gravadas no quadro: ${gravadas}`)
      for (const [k, x] of Object.entries(porVinculo)) console.log(`  ${k}: ${x.n} — R$ ${x.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}/mês`)
      console.log(`\nIgnorados (${ignorados.length}):`); ignorados.forEach(i => console.log('  ' + i))
      console.log(`\nAvisos (${avisos.length}):`); avisos.forEach(a => console.log('  ' + a))

      if (!APLICAR) throw new Reverter()
    })
    console.log('\nGRAVADO.')
  } catch (e) {
    if (e instanceof Reverter) console.log('\nPRÉVIA — nada gravado. Rode com --aplicar.')
    else throw e
  } finally {
    process.exit(0)
  }
}

main()
