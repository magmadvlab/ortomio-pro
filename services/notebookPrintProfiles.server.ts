import {partialAreaText} from './notebookPartialAreas'
import {bbchCode} from './notebookBbch'
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readRegisterReport } from './notebookRegisterReport'
import { readCadastre } from './notebookCadastre'
import { groupCadastralRotations } from './cadastralRotations'
import { planPages } from './cultivationPlan'
import { isOperationWaterField, notebookOperationForms } from './notebookOperationForms'
import type { NotebookPdfSection } from './notebookExport.server'
import { notebookPrintProfiles, type NotebookPrintProfile } from './notebookPrintProfiles'
import type { ExportEnvelope } from './regulatoryExportService.server'
import type { ProductionCycle } from './productionCycleRegister'

const join = (...values: unknown[]) => values.filter(value => value != null && value !== '').join(' · ')
const text = (value: unknown) => String(value ?? '')

export async function loadNotebookPrintProfile(db: SupabaseClient, envelope: ExportEnvelope, profile: NotebookPrintProfile, printWater=true, printAreas=true, printPartialAreas=false) {
  const sources: string[] = []
  const sections: NotebookPdfSection[] = []
  const { gardenId, period } = envelope
  if (profile === 'misura-214-basilicata' || profile === 'csr-basilicata' || profile === 'condizionalita' || profile === 'sqnpi') {
    const labels = {
      'misura-214-basilicata': { match:/\b(?:misura\s*214|reg\.?\s*ce\s*1698)\b/i, title:'Documenti e registrazioni archiviate per la Misura 214' },
      'csr-basilicata': { match:/\b(?:CSR|PAC|SRA\s*\d+|ACA\s*\d+)\b/i, title:'Documenti collegati a impegni CSR e PAC' },
      condizionalita: { match:/\b(?:BCAA|CGO|condizionalit[àa]|AMS)\b/i, title:'Documenti collegati alla condizionalità' },
      sqnpi: { match:/\bSQNPI\b/i, title:'Documenti SQNPI' },
    }
    const selected = labels[profile]
    const documents = await planPages(offset => db.from('notebook_documents')
      .select('title,category,campaign,valid_from,valid_until').eq('garden_id',gardenId)
      .order('id').range(offset,offset+99))
    sources.push('notebook_documents')
    sections.push(
      { title:'Perimetro del prospetto', rows:[['','','Registrazioni aziendali',
        profile === 'misura-214-basilicata'
          ? 'Archivio storico, annualità 2012. Riferimento: D.D. Basilicata 176 dell’11 aprile 2012, BUR n. 12.'
          : 'Riepilogo dei dati presenti nel Quaderno. Per il fascicolo usare anche le schede e le evidenze richieste per l’annualità e l’intervento.']] },
      { title:selected.title, rows:documents.filter(row => selected.match.test(join(row.title,row.category)) &&
        (!row.campaign || ((!period.from || Number(row.campaign)>=Number(period.from.slice(0,4))) &&
          (!period.to || Number(row.campaign)<=Number(period.to.slice(0,4))))) &&
        (!row.valid_from || !period.to || row.valid_from <= period.to) &&
        (!row.valid_until || !period.from || row.valid_until >= period.from)).map(row=>[
          text(row.valid_from),'',text(row.title),join(row.category,row.campaign,row.valid_until && 'Valido fino al '+row.valid_until),
        ]) },
    )
    if (profile === 'sqnpi') {
      const [receipts,dispatches,movements] = await Promise.all([
        planPages(offset=>db.from('notebook_production_receipts').select('received_on,supplier,product,lot_code,document,quantity,unit')
          .eq('garden_id',gardenId).order('received_on').order('id').range(offset,offset+99)),
        planPages(offset=>db.from('notebook_production_dispatches').select('dispatched_on,ddt_number,ddt_year,destination')
          .eq('garden_id',gardenId).order('dispatched_on').order('id').range(offset,offset+99)),
        planPages(offset=>db.from('notebook_stock_movements').select('operation_date,product_name,reason,lot_code,quantity,unit')
          .eq('garden_id',gardenId).order('operation_date').order('id').range(offset,offset+99)),
      ])
      const within = (value:string) => (!period.from || value>=period.from) && (!period.to || value<=period.to)
      sources.push('notebook_production_receipts','notebook_production_dispatches','notebook_stock_movements')
      sections.push(
        { title:'Produzioni in ingresso', rows:receipts.filter(row=>within(row.received_on)).map(row=>[
          row.received_on,'',row.product,join(row.supplier,row.lot_code,row.document, row.quantity+' '+row.unit),
        ]) },
        { title:'Produzioni in uscita', rows:dispatches.filter(row=>within(row.dispatched_on)).map(row=>[
          row.dispatched_on,'','DDT '+row.ddt_number+'/'+row.ddt_year,row.destination,
        ]) },
        { title:'Movimenti degli agrofarmaci', rows:movements.filter(row=>within(row.operation_date)).map(row=>[
          row.operation_date,'',row.product_name,join(row.reason,row.lot_code,row.quantity+' '+row.unit),
        ]) },
      )
    }
  } else if (profile === 'contoterzisti') {
    const contractors = await planPages(offset => db.from('certified_suppliers').select('name,type,status')
      .eq('garden_id', gardenId).eq('is_contractor', true).order('id').range(offset, offset+99))
    sources.push('certified_suppliers')
    sections.push(
      { title: 'Contoterzisti in anagrafica', rows: contractors.map(row => ['', '', text(row.name), join(row.type, row.status)]) },
      { title: 'Scheda da compilare per l’intervento', rows: [
        ['', '', 'Contoterzista', 'Ragione sociale ________________________________________'],
        ['', '', 'Intervento', 'Data ____________  Unità produttive ____________________'],
        ['', '', 'Mezzi e materiali', 'Attrezzatura, prodotto, lotto e quantità ____________________'],
        ['', '', 'Conferma', 'Operatore ____________________  Firma ____________________'],
      ] },
    )
  } else {
    const parcels = await planPages(offset => db.from('farm_parcels')
      .select('id,name,cadastral_municipality,belfiore_code,census_section,sheet,parcel,subparcel,area_ha')
      .eq('garden_id', gardenId).order('id').range(offset,offset+99))
    sources.push('farm_parcels')
    if (profile === 'catasto-rotazioni') {
      const rows = await planPages(offset => db.from('notebook_production_cycles')
        .select('id,parcel_id,campaign,cultivated_ha,fields,flags')
        .eq('garden_id',gardenId).order('id').range(offset,offset+99))
      sources.push('notebook_production_cycles')
      const cycles: ProductionCycle[] = rows.map(row => ({
        id: row.id, parcel: row.parcel_id, year: row.campaign, area: Number(row.cultivated_ha), fields: row.fields, flags: row.flags,
      }))
      const active = cycles.filter(cycle => (!period.from || cycle.fields.end >= period.from) && (!period.to || cycle.fields.start <= period.to))
      const stored = await planPages(offset=>db.from('notebook_cadastre_register').select('payload')
        .eq('garden_id',gardenId).order('id').range(offset,offset+99))
      sources.push('notebook_cadastral_parcels','notebook_cadastral_assignments')
      const cadastre = readCadastre(JSON.stringify(stored.map(row=>row.payload)))
      const activeById = new Map(active.map(cycle=>[cycle.id,cycle]))
      const allocated = new Set(cadastre.flatMap(parcel=>parcel.allocations.map(link=>link.cycleId)))
      const {rotations,unmatched} = groupCadastralRotations(active.filter(cycle=>!allocated.has(cycle.id)),parcels,false)
      const cadastralName = (parcel: typeof cadastre[number]) => join(parcel.municipality,parcel.section,
        'Foglio '+parcel.sheet,'Particella '+parcel.number,parcel.subparcel&&'Subalterno '+parcel.subparcel)
      const assignedRotations = cadastre.flatMap(parcel=>parcel.allocations.flatMap(link=>{
        const cycle=activeById.get(link.cycleId)
        return cycle?[[cycle.fields.start,cycle.fields.name,cycle.fields.crop,
          join(cadastralName(parcel),'Fine '+cycle.fields.end)]]:[]
      })).sort((a,b)=>a[0].localeCompare(b[0]))
      sections.push({
        title:'Particelle catastali registrate e superfici assegnate',
        rows:cadastre.flatMap(parcel=>{
          const name=cadastralName(parcel)
          return [['',name,'Superficie catastale',parcel.area+' ha'],
            ...parcel.allocations.flatMap(link=>{
              const cycle=activeById.get(link.cycleId)
              return cycle?[[cycle.fields.start,name,cycle.fields.name,join(cycle.fields.crop,link.area+' ha assegnati','Fine '+cycle.fields.end)]]:[]
            })]
        }),
      })

      sections.push(
        { title: 'Riferimenti catastali degli appezzamenti', rows: parcels.filter(row => row.sheet && row.parcel).map(row => [
          '', text(row.name), text(row.cadastral_municipality),
          join(row.census_section && 'Sezione ' + row.census_section, 'Foglio ' + row.sheet,
            'Particella ' + row.parcel, row.subparcel && 'Subalterno ' + row.subparcel, row.area_ha == null ? '' : row.area_ha + ' ha'),
        ]) },
        { title: 'Successioni ricavate dai cicli registrati', rows: [...assignedRotations,...rotations.flatMap(rotation => rotation.phases.map(phase => [
          phase.start, phase.name, phase.crop, join(rotation.label, 'Fine ' + phase.end),
        ]))] },
        { title: 'Cicli senza riferimenti catastali', rows: unmatched.map(name => ['',name,'Riferimenti mancanti','']) },
      )
      if(printAreas && cadastre.length){
        // Allocation rows describe portions or successive uses of these same parcels.
        const hectares=cadastre.reduce((total,parcel)=>total+parcel.area,0)
        sections.push({title:'Riepilogo delle superfici catastali',rows:[
          ['','','Superficie delle particelle registrate',hectares.toLocaleString('it-IT',{maximumFractionDigits:8})+' ha'],
        ]})
      }
      const history = await readRegisterReport(db,gardenId,period.from,period.to)
      sections.push(...history.filter(section => ['Rotazioni catastali','Rotazioni storiche del browser'].includes(section.title)))
      sources.push('notebook_cadastral_rotations','notebook_cadastral_rotation_cycles','notebook_legacy_rotations')
    } else {
      const ops = await planPages(offset => {
        let query = db.from('notebook_operation_records').select('operation,occurred_on,parcel_ids,details,notes')
          .eq('garden_id',gardenId).neq('operation','Calcola botte')
        if (period.from) query = query.gte('occurred_on',period.from)
        if (period.to) query = query.lte('occurred_on',period.to)
        return query.order('occurred_on').order('id').range(offset,offset+99)
      })
      sources.push('notebook_operation_records')
      const names = new Map(parcels.map(parcel => [parcel.id, parcel.name]))
      sections.push({ title: 'Operazioni aggiuntive registrate', rows: ops.map(row => [
        row.occurred_on, row.parcel_ids.map((id:string) => names.get(id) ?? id).join(', '), row.operation,
        join(...(notebookOperationForms[row.operation]?.fields ?? []).flatMap(([key,label]) => {
          const value = row.details?.[key]
          if ((!printWater && isOperationWaterField(key)) || value == null || value === '') return []
          return [label + ' ' + (typeof value === 'boolean' ? value ? 'Sì' : 'No' : value)]
        }),printPartialAreas ? partialAreaText(row.details??{}) : '',row.details?.effectiveAreaSqm!=null ? 'Superficie effettiva '+row.details.effectiveAreaSqm+' m²' : '',bbchCode(row.details?.bbchStage) && 'BBCH '+bbchCode(row.details?.bbchStage),row.notes),
      ]) })
    }
  }
  return { title: notebookPrintProfiles[profile], sections, sources, sectionsOnly: profile === 'catasto-rotazioni' || profile === 'contoterzisti' }
}
