'use client'

// "Levar ao orçamento": grava um fornecedor da mesa numa versão de orçamento, com a
// redução negociada. A prévia se refaz sozinha a cada escolha; confirmar grava o
// que a prévia mostrou — o servidor recalcula e recusa se os números mudaram.
// Ver Decisão 34.

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PT_MONTHS_SHORT } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/states/empty-state'
import { ErrorState } from '@/components/states/error-state'
import { LoadingState } from '@/components/states/loading-state'
import {
  FORMATOS_ENVIO, MODOS_ENVIO, ROTULO_FORMATO, ROTULO_MODO,
  type FormatoEnvio, type ItemMesa, type ModoEnvio,
} from '@/lib/fornecedores-types'
import type { NaturezaParaEnvio, PreviaDeEnvio, VersaoParaEnvio } from '@/lib/fornecedores-orcamento'
import { getOpcoesDeEnvio, levarAoOrcamento, preverEnvioAoOrcamento } from '@/server/fornecedores'
import { CaixaTabela, CLASSE_TABELA, CLASSE_THEAD, moeda, numero, rotuloMes } from './pecas'

const EXPLICA_MODO: Record<ModoEnvio, string> = {
  economia: 'Lança só o valor economizado, como redutor na natureza do fornecedor. Use quando a versão já orça esse gasto.',
  completo: 'Lança o gasto do fornecedor depois da redução. Use quando a versão ainda não orça esse gasto.',
}

export function LevarAoOrcamento({ item, periodo, versaoInicial, onFechar, onEnviado }: {
  item: ItemMesa
  periodo: { de: string; ate: string }
  /** Reenvio: abre já na versão onde o fornecedor está. */
  versaoInicial?: string
  onFechar: () => void
  onEnviado: () => void
}) {
  const [opcoes, setOpcoes] = useState<{ versoes: VersaoParaEnvio[]; naturezas: NaturezaParaEnvio[] } | null>(null)
  const [erroOpcoes, setErroOpcoes] = useState<string | null>(null)
  const [versionId, setVersionId] = useState(versaoInicial ?? '')
  const [modo, setModo] = useState<ModoEnvio>('completo')
  const [modoEscolhido, setModoEscolhido] = useState(false)
  const [formato, setFormato] = useState<FormatoEnvio>('media')
  const [mesInicio, setMesInicio] = useState(1)
  const [naturezaSemDestinoId, setNaturezaSemDestinoId] = useState<string>('')
  const [previa, setPrevia] = useState<PreviaDeEnvio | null>(null)
  const [erroPrevia, setErroPrevia] = useState<string | null>(null)
  const [calculando, setCalculando] = useState(false)
  const [gravando, setGravando] = useState(false)
  const pedido = useRef(0)

  function carregarOpcoes() {
    setErroOpcoes(null); setOpcoes(null)
    getOpcoesDeEnvio()
      .then((r) => {
        if ('error' in r) { setErroOpcoes(r.error); return }
        setOpcoes(r)
        setVersionId((v) => (v && r.versoes.some((x) => x.id === v) ? v : r.versoes[0]?.id ?? ''))
      })
      .catch(() => setErroOpcoes('Não foi possível carregar as versões de orçamento.'))
  }
  useEffect(carregarOpcoes, [])

  // A prévia se refaz a cada escolha; só a resposta do último pedido vale.
  useEffect(() => {
    if (!versionId) return
    const n = ++pedido.current
    setCalculando(true); setErroPrevia(null)
    preverEnvioAoOrcamento({
      chave: item.chave, versionId, modo, formato, mesInicio,
      naturezaSemDestinoId: naturezaSemDestinoId || null, periodo,
    })
      .then((r) => {
        if (n !== pedido.current) return
        if ('error' in r) { setPrevia(null); setErroPrevia(r.error); return }
        setPrevia(r)
        // A sugestão vale até a pessoa escolher o modo por conta própria.
        if (!modoEscolhido && r.modoSugerido !== modo) setModo(r.modoSugerido)
      })
      .catch(() => { if (n === pedido.current) { setPrevia(null); setErroPrevia('Não foi possível calcular a prévia. Tente de novo.') } })
      .finally(() => { if (n === pedido.current) setCalculando(false) })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versionId, modo, formato, mesInicio, naturezaSemDestinoId, item.chave, item.tipo, item.reducao, periodo.de, periodo.ate])

  async function confirmar() {
    if (!previa) return
    setGravando(true)
    try {
      const r = await levarAoOrcamento(
        { chave: item.chave, versionId, modo, formato, mesInicio, naturezaSemDestinoId: naturezaSemDestinoId || null, periodo },
        { totalCentavos: previa.plano.totalCentavos, series: previa.plano.series.length },
      )
      if ('error' in r) { toast.error(r.error); return }
      toast.success(`${item.rotulo} levado ao orçamento ${previa.versao.nome}: ${moeda.format(r.totalCentavos / 100)} no ano.`)
      onEnviado()
    } catch {
      toast.error('Não foi possível levar ao orçamento. Tente de novo.')
    } finally {
      setGravando(false)
    }
  }

  const campo = 'h-8 rounded-md border bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60'
  const versao = opcoes?.versoes.find((v) => v.id === versionId)

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !gravando) onFechar() }}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>Levar ao orçamento: {item.rotulo}</DialogTitle>
          <DialogDescription>
            O fornecedor entra numa versão de orçamento com a redução negociada. Levar de novo substitui o que já foi levado
            nesta versão. No orçamento ele fica só para leitura: para mudar, altere a negociação aqui e leve de novo.
          </DialogDescription>
        </DialogHeader>

        {erroOpcoes ? (
          <ErrorState title="Não deu para abrir" description={erroOpcoes} onRetry={carregarOpcoes} />
        ) : !opcoes ? (
          <LoadingState variant="skeleton" rows={4} />
        ) : !opcoes.versoes.length ? (
          <div className="space-y-2 text-center">
            <EmptyState title="Nenhuma versão de orçamento aberta"
              description="Crie uma versão em Orçamento (ou desarquive uma) para levar o fornecedor a ela." />
            <Link href="/orcamento" className="text-sm underline underline-offset-2">Ir para Orçamento</Link>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <label className="space-y-1 text-xs">
                <span className="text-muted-foreground">Versão</span>
                <select className={cn(campo, 'w-full')} value={versionId} onChange={(e) => setVersionId(e.target.value)} disabled={gravando}>
                  {opcoes.versoes.map((v) => <option key={v.id} value={v.id}>{v.nome} ({v.fiscalYear})</option>)}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-muted-foreground">Formato</span>
                <select className={cn(campo, 'w-full')} value={formato} onChange={(e) => setFormato(e.target.value as FormatoEnvio)} disabled={gravando}>
                  {FORMATOS_ENVIO.map((f) => (
                    <option key={f} value={f}>{f === 'mes_a_mes' && versao ? `Mês a mês de ${versao.fiscalYear - 1}` : ROTULO_FORMATO[f]}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-muted-foreground">A partir de</span>
                <select className={cn(campo, 'w-full')} value={mesInicio} onChange={(e) => setMesInicio(Number(e.target.value))} disabled={gravando}>
                  {PT_MONTHS_SHORT.map((m, i) => <option key={m} value={i + 1}>{m}{versao ? `/${String(versao.fiscalYear).slice(2)}` : ''}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-muted-foreground">Gasto sem natureza vai para</span>
                <select className={cn(campo, 'w-full')} value={naturezaSemDestinoId} onChange={(e) => setNaturezaSemDestinoId(e.target.value)} disabled={gravando}>
                  <option value="">Fica de fora</option>
                  {opcoes.naturezas.map((n) => <option key={n.id} value={n.id}>{n.rotulo}</option>)}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="O que levar">
              {MODOS_ENVIO.map((m) => (
                <button key={m} type="button" role="radio" aria-checked={modo === m} disabled={gravando}
                  onClick={() => { setModo(m); setModoEscolhido(true) }}
                  className={cn('rounded-lg border p-3 text-left text-xs transition-colors',
                    modo === m ? 'border-emerald-700 bg-emerald-700/5' : 'hover:border-foreground/40')}>
                  <span className="font-medium">
                    {ROTULO_MODO[m]}
                    {previa?.modoSugerido === m && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">recomendado</span>}
                  </span>
                  <span className="mt-1 block text-muted-foreground">{EXPLICA_MODO[m]}</span>
                </button>
              ))}
            </div>

            <Previa previa={previa} erro={erroPrevia} calculando={calculando} formato={formato} />
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={gravando}>Cancelar</Button>
          <Button onClick={confirmar} disabled={!previa || calculando || gravando}>
            {gravando && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
            {previa?.seriesExistentes ? 'Substituir no orçamento' : 'Levar ao orçamento'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Previa({ previa, erro, calculando, formato }: {
  previa: PreviaDeEnvio | null; erro: string | null; calculando: boolean; formato: FormatoEnvio
}) {
  if (erro) return <ErrorState title="Não há o que levar" description={erro} />
  if (!previa) return <LoadingState variant="skeleton" rows={3} />
  const { plano } = previa
  const ref = plano.referencia
  return (
    <div className={cn('space-y-2', calculando && 'opacity-60')}>
      <p className="text-xs text-muted-foreground">
        {ref && formato === 'media'
          ? <>Média de {ref.meses.map((m) => rotuloMes(m, '')).join(', ')}: {moeda.format(ref.antes)} por mês antes, {moeda.format(ref.depois)} depois ({moeda.format(ref.economiaMensal)} de economia). </>
          : null}
        {previa.modo === 'economia'
          ? <>Entra como <b>redutor</b> ({previa.descricao}). </>
          : <>Entra como <b>gasto</b> ({previa.descricao}). </>}
        {previa.seriesExistentes > 0 && <>Substitui {previa.seriesExistentes} lançamento(s) deste fornecedor já levados a esta versão.</>}
      </p>

      {previa.avisos.length > 0 && (
        <ul className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-300">
          {previa.avisos.map((a) => <li key={a}>{a}</li>)}
        </ul>
      )}

      <CaixaTabela>
        <table className={CLASSE_TABELA}>
          <thead className={CLASSE_THEAD}>
            <tr>
              <th className="sticky left-0 z-20 min-w-[200px]">Natureza</th>
              {plano.meses.map((m) => <th key={m} className="!text-right">{rotuloMes(m, '')}</th>)}
              <th className="!text-right">Total</th>
              <th className="!text-right" title="O que a versão já orça nesta natureza, sem contar este fornecedor">Já orçado</th>
            </tr>
          </thead>
          <tbody>
            {plano.series.map((s) => (
              <tr key={s.categoryId}>
                <td className="sticky left-0 z-[1] bg-background px-2 py-1.5">{s.natureza}</td>
                {s.centavos.map((c, i) => <td key={i} className="px-2 py-1.5 text-right">{c ? numero.format(c / 100) : ''}</td>)}
                <td className="px-2 py-1.5 text-right font-medium">{numero.format(s.totalCentavos / 100)}</td>
                <td className="px-2 py-1.5 text-right text-muted-foreground">{numero.format((previa.jaOrcadoPorNatureza[s.categoryId] ?? 0) / 100)}</td>
              </tr>
            ))}
            <tr className="sticky bottom-0 bg-muted font-medium">
              <td className="sticky left-0 bg-muted px-2 py-1.5">Total</td>
              {plano.meses.map((_, i) => (
                <td key={i} className="px-2 py-1.5 text-right">{numero.format(plano.series.reduce((a, s) => a + s.centavos[i], 0) / 100)}</td>
              ))}
              <td className="px-2 py-1.5 text-right">{numero.format(plano.totalCentavos / 100)}</td>
              <td className="px-2 py-1.5 text-right">{numero.format(previa.jaOrcadoCentavos / 100)}</td>
            </tr>
          </tbody>
        </table>
      </CaixaTabela>
    </div>
  )
}
