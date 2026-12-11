'use client'

import type {CampaignPeriod} from '@/services/notebookCampaign'
import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from '@/config/supabase'
import { useAuth } from '@/packages/core/hooks/useAuth'
import type { NotebookEntry, NotebookRow } from '@/services/campaignNotebookService'
import { filterStatistics, statisticsData, statisticsSections, type StatisticsFilters, type StatisticsOperation, type StatisticsSection } from '@/services/notebookStatistics'
import { planPages } from '@/services/cultivationPlan'
import { planClient, PlanList } from './PlanList'
import { control, primary, secondary } from './FarmProfileForm'
import { useProductionCycles } from './useProductionCycles'

export function NotebookStatistics({ garden, year, period, parcel, plots, entries, legacy }: {
  garden: string; year: number; period:CampaignPeriod; parcel: string; plots: NotebookRow[]; entries: NotebookEntry[]; legacy: boolean
}) {
  const { user } = useAuth()
  const { cycles, error, refresh } = useProductionCycles(garden, user?.id)
  const [section, setSection] = useState<StatisticsSection>(statisticsSections[0])
  const [provinces, setProvinces] = useState<Record<string,string>>({})
  const [provinceError, setProvinceError] = useState(false)
  const farmIds = [...new Set(plots.flatMap(plot => typeof plot.farm_id === 'string' ? [plot.farm_id] : []))].sort().join(',')
  useEffect(() => {
    const db = getSupabaseClient()
    if (!db || !farmIds) return
    let current = true
    void db.from('farm_profiles').select('id,province').in('id', farmIds.split(',')).then(({data,error}) => {
      if (!current) return
      setProvinceError(Boolean(error))
      setProvinces(Object.fromEntries((data ?? []).map(row => [row.id, row.province ?? ''])))
    })
    return () => { current = false }
  }, [farmIds])

  const loadOperations = useCallback(async () => {
    const db = planClient()
    return await planPages(offset => db.from('notebook_operation_records')
      .select('occurred_on,operation,parcel_ids,details,notes')
      .eq('garden_id', garden).order('occurred_on').order('id').range(offset, offset + 99)) as StatisticsOperation[]
  }, [garden])
  const table = (operations: StatisticsOperation[]) => <StatisticsTable key={section} section={section} year={year} period={period}
    {...statisticsData(section, cycles ?? [], plots, entries, parcel, provinces, operations)}/>

  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Statistiche</h2>
    <div role="group" aria-label="Tipo di statistica" className="flex flex-wrap gap-2">
      {statisticsSections.map(item => <button key={item} type="button" aria-pressed={section === item}
        className={section === item ? primary : secondary} onClick={() => setSection(item)}>{item}</button>)}
    </div>
    {section === 'Unità produttive' && provinceError && <p role="status">Province aziendali non disponibili.</p>}
    {section === 'Unità produttive' && !cycles
      ? error ? <p role="alert">Impossibile caricare le unità produttive. <button className={secondary} onClick={refresh}>Riprova</button></p>
        : <p role="status">Caricamento delle unità produttive…</p>
      : section === 'Unità produttive' || legacy ? table([])
        : <PlanList title="Statistiche delle operazioni" load={loadOperations} renderEmpty>{table}</PlanList>}
  </section>
}

function StatisticsTable({ section, year, period, columns, rows }: {
  section: StatisticsSection; year: number; period:CampaignPeriod; columns: string[]; rows: ReturnType<typeof statisticsData>['rows']
}) {
  const units = section === 'Unità produttive'
  const [filters, setFilters] = useState<StatisticsFilters>(period)
  const [applied, setApplied] = useState<StatisticsFilters>()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)
  const result = applied ? filterStatistics(rows, applied) : undefined
  const change = (key: string, value: string) => {
    setFilters(current => ({ ...current, [key]: value }))
    setApplied(undefined)
    setExportError(false)
  }
  const selects = units ? ['Sede di conferimento', 'Provincia aziendale', 'Codice appezzamento', 'Coltura', 'Coltura precedente']
    : ['Appezzamento', 'Coltura', 'Intervento', ...(section === 'Agrofarmaci' ? ['Prodotto', 'Sostanza attiva'] : [])]
  const ranges = [['from', 'to', 'Periodo'], ...(units ? [
    ['flowerFrom', 'flowerTo', 'Data di fioritura'], ['harvestFrom', 'harvestTo', 'Data di prima raccolta'],
    ['minArea', 'maxArea', 'Superficie (ha)'],
  ] : [])]
  const invalidRange = ranges.find(([from,to]) => filters[from] && filters[to] &&
    (from === 'minArea' ? Number(filters[from]) > Number(filters[to]) : filters[from] > filters[to]))

  async function exportExcel() {
    if (!result?.length) return
    setExporting(true)
    setExportError(false)
    try {
      const { statisticsWorkbook } = await import('@/services/notebookStatisticsWorkbook')
      const blob = new Blob([new Uint8Array(statisticsWorkbook(columns, result))], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'statistiche-' + section.toLocaleLowerCase('it').replaceAll(' ', '-') + '-' + year + '.xlsx'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setExportError(true)
    } finally {
      setExporting(false)
    }
  }

  return <>
    {section === 'Esportazioni per la sostenibilità' && <p className="text-sm">Dati registrati di irrigazioni, concimazioni e raccolte.</p>}
    <form data-notebook-filters className="space-y-4" onSubmit={event => {
      event.preventDefault()
      if (!invalidRange) setApplied(filters)
    }}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {selects.map(column => <label key={column}>{column}
          <select className={control} value={filters[column] ?? ''} onChange={event => change(column, event.target.value)}>
            <option value="">Tutti</option>
            {[...new Set(rows.map(row => String(row.values[column] ?? '')).filter(Boolean))]
              .sort((a,b) => a.localeCompare(b, 'it')).map(value => <option key={value}>{value}</option>)}
          </select>
        </label>)}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {ranges.map(([from,to,title]) => <fieldset key={from} className="grid min-w-0 grid-cols-2 gap-2">
          <legend className="font-medium">{title}</legend>
          {[from,to].map((key,i) => <label key={key}>{from === 'minArea' ? ['Minima','Massima'][i] : ['Da','A'][i]}
            <input className={control} type={from === 'minArea' ? 'number' : 'date'} min={from === 'minArea' ? 0 : undefined}
              step={from === 'minArea' ? 'any' : undefined} value={filters[key] ?? ''} onChange={event => change(key, event.target.value)}/>
          </label>)}
        </fieldset>)}
      </div>
      {invalidRange && <p role="alert">Verifica gli estremi del filtro {invalidRange[2]}.</p>}
      <div className="flex flex-wrap gap-2">
        <button className={primary} type="submit" disabled={Boolean(invalidRange) || exporting}>Visualizza</button>
        <button className={secondary} type="button" disabled={!result?.length || exporting} onClick={exportExcel}>Esporta Excel</button>
      </div>
      {exportError && <p role="alert">Impossibile generare il foglio Excel. Riprova.</p>}
    </form>
    {result && <p role="status">{result.length ? `${result.length} righe` : 'Nessun risultato per i filtri selezionati.'}</p>}
    {!!result?.length && <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Risultati filtrati</caption>
        <thead className="bg-gray-50"><tr>{columns.map(column => <th className="p-2" key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody className="divide-y">{result.map((row,index) => <tr key={index}>
          {columns.map(column => <td className="p-2" key={column}>{(row.values[column] ?? '') === '' ? '—' : row.values[column]}</td>)}
        </tr>)}</tbody>
      </table>
    </div>}
  </>
}
