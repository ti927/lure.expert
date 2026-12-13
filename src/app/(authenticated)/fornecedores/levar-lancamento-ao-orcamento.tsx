'use client'

import { useCallback, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { CalendarPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { SeriesDialog, type SeriesPrefill } from '@/components/budget/series-dialog'
import type { BudgetVersionListItem } from '@/lib/budget-types'
import type { LancamentoFornecedor } from '@/lib/fornecedores-types'
import type { CategoryItem, SimpleDimensionItem } from '@/components/transacoes-shared/types'
import { listBudgetVersions } from '@/server/budget'
import { getLeafCategories, getCostCenters, getBusinessUnits, getLegalEntities, getContactOptions } from '@/server/dimensions'

interface DimensionLists {
  leafCategories: CategoryItem[]
  costCenters: SimpleDimensionItem[]
  businessUnits: SimpleDimensionItem[]
  legalEntities: SimpleDimensionItem[]
  contactOptions: SimpleDimensionItem[]
}

export function BotaoLevarLancamentoAoOrcamento({ lancamento }: { lancamento: LancamentoFornecedor }) {
  const [openVersionPicker, setOpenVersionPicker] = useState(false)
  const [versions, setVersions] = useState<BudgetVersionListItem[]>([])
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null)
  const [dims, setDims] = useState<DimensionLists | null>(null)
  const [openSeries, setOpenSeries] = useState(false)
  const [loading, startTransition] = useTransition()

  const handleClick = useCallback(() => {
    startTransition(async () => {
      try {
        const vs = await listBudgetVersions()
        const editaveis = vs.filter(v => v.status !== 'arquivado')
        if (!editaveis.length) {
          toast.error('Nenhuma versão de orçamento disponível. Crie uma em /orcamento.')
          return
        }
        setVersions(editaveis)
        const ativa = editaveis.find(v => v.isActive)
        setSelectedVersionId(ativa?.id ?? editaveis[0].id)
        setOpenVersionPicker(true)
      } catch {
        toast.error('Erro ao carregar versões de orçamento.')
      }
    })
  }, [])

  const handleConfirmVersion = useCallback(() => {
    if (!selectedVersionId) return
    startTransition(async () => {
      try {
        const [lc, cc, bu, le, co] = await Promise.all([
          getLeafCategories(), getCostCenters(), getBusinessUnits(), getLegalEntities(), getContactOptions(),
        ])
        setDims({ leafCategories: lc, costCenters: cc, businessUnits: bu, legalEntities: le, contactOptions: co })
        setOpenVersionPicker(false)
        setOpenSeries(true)
      } catch {
        toast.error('Erro ao carregar dimensões.')
      }
    })
  }, [selectedVersionId])

  const version = versions.find(v => v.id === selectedVersionId)
  const prefill: SeriesPrefill = {
    description: lancamento.descricao,
    direction: 'outflow',
    categoryId: lancamento.naturezaId,
    costCenterId: lancamento.costCenterId,
    businessUnitId: lancamento.businessUnitId,
    legalEntityId: lancamento.legalEntityId,
    contactId: lancamento.contactId,
    baseAmount: lancamento.valor,
  }

  return (
    <>
      <button
        type="button"
        title="Levar ao orçamento"
        className="inline-flex items-center justify-center rounded p-0.5 text-muted-foreground hover:text-emerald-700 hover:bg-emerald-50 transition-colors mr-1.5"
        onClick={handleClick}
        disabled={loading}
      >
        <CalendarPlus className="h-3.5 w-3.5" />
      </button>

      <Dialog open={openVersionPicker} onOpenChange={setOpenVersionPicker}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Versão do orçamento</DialogTitle>
            <DialogDescription>Escolha a versão onde criar o lançamento orçado.</DialogDescription>
          </DialogHeader>
          <Select value={selectedVersionId ?? undefined} onValueChange={setSelectedVersionId}>
            <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
            <SelectContent>
              {versions.map(v => (
                <SelectItem key={v.id} value={v.id}>
                  {v.name} ({v.fiscalYear}){v.isActive ? ' — ativa' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex justify-end gap-2 mt-2">
            <Button variant="outline" onClick={() => setOpenVersionPicker(false)}>Cancelar</Button>
            <Button onClick={handleConfirmVersion} disabled={!selectedVersionId || loading}>
              {loading ? 'Carregando...' : 'Continuar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {dims && version && (
        <SeriesDialog
          open={openSeries}
          onOpenChange={setOpenSeries}
          mode="create"
          versionId={version.id}
          fiscalYear={version.fiscalYear}
          prefill={prefill}
          leafCategories={dims.leafCategories}
          costCenters={dims.costCenters}
          businessUnits={dims.businessUnits}
          legalEntities={dims.legalEntities}
          contactOptions={dims.contactOptions}
          onSaved={() => {
            setOpenSeries(false)
            toast.success('Lançamento orçado criado.')
          }}
        />
      )}
    </>
  )
}
