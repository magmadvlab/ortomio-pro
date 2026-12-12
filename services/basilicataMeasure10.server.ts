import {partialAreaText} from './notebookPartialAreas'
import {isOperationWaterField,notebookOperationForms} from './notebookOperationForms'
import {bbchCode} from './notebookBbch'
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isNotebookFertilizationDetails, recordedFertilizationArea } from './notebookFertilizationService'
import { planPages } from './cultivationPlan'
import type { ExportEnvelope } from './regulatoryExportService.server'
import type { NotebookPdfSection } from './notebookExport.server'

import type { BasilicataPrintProfile } from './basilicataPrintProfiles'

type Row = Record<string, unknown>
const join = (...values: unknown[]) => values.filter(value => value != null && value !== '' && value !== false).join(' / ')
const text = (value: unknown) => String(value ?? '')
const within = (value: unknown, period: ExportEnvelope['period']) =>
  typeof value === 'string' && (!period.from || value >= period.from) && (!period.to || value <= period.to)

export async function loadBasilicataPrintSections(db: SupabaseClient, garden: {id:string;user_id?:string}, period: ExportEnvelope['period'], profile: BasilicataPrintProfile, printWater=true, printPartialAreas=false) {
  if (!garden.user_id) throw Error('export_owner_required')
  const sources: string[] = []
  const sra01 = profile === 'basilicata-sra01'
  async function rows(table: string, columns: string, scope: 'garden_id'|'user_id' = 'garden_id', optional = false): Promise<Row[] | null> {
    let absent = false
    const values = await planPages(offset => db.from(table).select(columns)
      .eq(scope,scope==='garden_id'?garden.id:garden.user_id!).order('id').range(offset,offset+99).overrideTypes<Row[], {merge:false}>()
      .then(result => {
        if (table==='fertilizer_application_logs' && result.error?.code==='42703' &&
          result.error.message.includes('voided_at') && columns.includes(',voided_at,')) {
          columns=columns.replace(',voided_at,',',')
          return db.from(table).select(columns).eq('garden_id',garden.id).order('id')
            .range(offset,offset+99).overrideTypes<Row[], {merge:false}>()
        }
        if (optional && (result.error?.code==='42P01'||result.error?.code==='PGRST205')) {
          absent=true
          return {data:[],error:null}
        }
        return result
      }))
    if (absent) return null
    sources.push(table)
    return values
  }

  const [plots,farms,cycles,equipment,stock,fertilizerStock,phytoMoves,fertilizerMoves,operations,documents,fertilizations] = await Promise.all([
    rows('farm_parcels','id,farm_id,name,cadastral_municipality,sheet,parcel,subparcel,area_ha'),
    rows('farm_profiles','id,legal_name,cuaa','user_id'),
    rows('notebook_production_cycles','id,parcel_id,cultivated_ha,fields,protocol_changes'),
    rows('farm_equipment','id,name,type,plate_or_serial,last_calibration_date,calibration_months','user_id'),
    rows('phyto_inventory','id,product_name,lot_code,quantity,quantity_unit'),
    rows('fertilizer_inventory','id,fertilizer_name,quantity,quantity_unit'),
    rows('notebook_stock_movements','id,product_name,lot_code,operation_date,reason,unit,quantity', 'garden_id', true),
    rows('notebook_fertilizer_movements','id,inventory_id,payload', 'garden_id', true),
    rows('notebook_operation_records','id,operation,occurred_on,parcel_ids,details,notes'),
    sra01 ? rows('notebook_documents','id,title,category,campaign,valid_from,valid_until,reference') : Promise.resolve([]),
    sra01 ? rows('fertilizer_application_logs','id,voided_at,application_date,fertilizer_name,dosage,dosage_unit,nitrogen_n,phosphorus_p,potassium_k,area_applied,notebook_details,notebook_operation_id,requested_area:notebook_request->effectiveAreaSqm') : Promise.resolve([]),
  ])
  const plotNames = new Map(plots?.map(plot=>[plot.id,plot.name]))
  const farmIds = new Set(plots?.map(plot=>plot.farm_id))
  const fertilizerNames = new Map(fertilizerStock?.map(row=>[row.id,row.fertilizer_name]))
  const sections: NotebookPdfSection[] = [
    { title: 'Riferimenti e perimetro', rows: [
      ['', '', 'Fonte regionale', sra01
        ? 'DD 99 - annualità 2026 - SRA01 ACA01, CSR Basilicata 2023-2027. Rinvio alla DGR 952 del 30 dicembre 2022 e ai DPI regionali.'
        : 'DD 217 del 9 marzo 2022 - proroga annualità 2022 - Misura 10.1.1 del PSR Basilicata 2014-2022. Rinvio alla DGR 1178/2016.'],
      ['', '', 'Tipo di documento', 'Prospetto OrtoMio delle registrazioni disponibili. Il periodo selezionato non attesta adesione alla misura o conformità al disciplinare.'],
    ]},
    { title: 'Anagrafica aziendale e superfici', rows: [
      ...(farms??[]).filter(farm=>farmIds.has(farm.id)).map(farm=>['','',text(farm.legal_name),'CUAA '+text(farm.cuaa)]),
      ...(plots??[]).map(plot=>['',text(plot.name),'Appezzamento',join(plot.cadastral_municipality,
        plot.sheet&&'Foglio '+plot.sheet,plot.parcel&&'Particella '+plot.parcel,plot.subparcel&&'Subalterno '+plot.subparcel,
        plot.area_ha!=null&&plot.area_ha+' ha')]),
    ]},
    { title: sra01 ? 'Suolo e avvicendamento colturale' : 'Avvicendamento colturale e cicli', rows: (cycles??[]).flatMap(cycle=>{
      const fields=cycle.fields as Record<string,unknown>
      if (!fields || (period.from && fields.end && text(fields.end)<period.from) || (period.to && text(fields.start)>period.to)) return []
      return [[text(fields.start),text(plotNames.get(cycle.parcel_id)),join(fields.crop,fields.variety),
        join(fields.end&&'Fine '+fields.end,fields.planting&&'Impianto '+fields.planting,cycle.cultivated_ha+' ha',sra01&&fields.protocol&&'Protocollo '+fields.protocol)]]
    })},
    { title: 'Operazioni colturali integrative', rows:(operations??[]).filter(row=>row.operation!=='Calcola botte' && row.operation!=='Smaltimento rifiuti' &&
      (!sra01 || row.operation!=='Irrigazioni') && within(row.occurred_on,period)).map(row=>[
      text(row.occurred_on),Array.isArray(row.parcel_ids)?row.parcel_ids.map(id=>plotNames.get(id)??id).join(', '):'',text(row.operation),
      join(...Object.entries((row.details??{}) as Row).flatMap(([field,value])=>{
        if(field==='effectiveAreaSqm')return ['Superficie effettiva '+value+' m²']
        if(field==='wholeParcel'||field==='bufferAreaSqm'||field==='fraction')return []
        if(isOperationWaterField(field)){
          if(!printWater || value==null)return []
          const label=notebookOperationForms[String(row.operation)]?.fields.find(([key])=>key===field)?.[1]
          return label?[label+' '+value]:[]
        }
        return [field==='bbchStage'?'BBCH '+bbchCode(value):field+': '+String(value)]
      }),printPartialAreas ? partialAreaText((row.details??{}) as Row) : '',row.notes),
    ])},
    { title: 'Agrofarmaci - movimenti del periodo', rows:phytoMoves===null ? [['','','Archivio non disponibile','Registro dei movimenti non disponibile per questo export.']] :
      phytoMoves.filter(row=>within(row.operation_date,period)).map(row=>[text(row.operation_date),'',text(row.product_name),join(row.reason,row.lot_code,join(row.quantity,row.unit))])},
    { title: 'Fertilizzanti - movimenti del periodo', rows:fertilizerMoves===null ? [['','','Archivio non disponibile','Registro dei movimenti non disponibile per questo export.']] :
      fertilizerMoves.flatMap(row=>{
        const payload=(row.payload??{}) as Row
        return within(payload.date,period)?[[text(payload.date),'',text(fertilizerNames.get(row.inventory_id)??row.inventory_id),
          join(payload.reason==='Carico' && text(payload.notes).startsWith('Storno fertilizzazione · ') ? 'Storno fertilizzazione' : payload.reason,payload.quantity,payload.unit)]]:[]
      })},
    { title: 'Giacenze consultate alla data di stampa', rows: [
      ...(stock??[]).map(row=>['','','Agrofarmaco',join(row.product_name,row.lot_code,row.quantity,row.quantity_unit)]),
      ...(fertilizerStock??[]).map(row=>['','','Fertilizzante',join(row.fertilizer_name,row.quantity,row.quantity_unit)]),
    ]},
    { title: 'Macchine distributrici e tarature registrate', rows:(equipment??[]).map(row=>[
      text(row.last_calibration_date),'',text(row.name),join(row.type,row.plate_or_serial,row.calibration_months&&row.calibration_months+' mesi'),
    ])},
  ]
  const operationAreas = new Map((fertilizations ?? [])
    .filter(row => row.id && row.id === row.notebook_operation_id)
    .map(row => [row.id, recordedFertilizationArea(row)]))
  if (sra01) sections.push({
    title: 'Registro delle fertilizzazioni - dettaglio per prodotto',
    rows: (fertilizations ?? []).filter(row => !row.voided_at && within(row.application_date, period)).map(row => {
      const units = isNotebookFertilizationDetails(row.notebook_details) ? row.notebook_details.productionUnits : []
      const parcels: string[] = []
      const areas = units.map(unit => {
        const active = (cycles ?? []).filter(cycle => {
          const fields = cycle.fields as Row | null
          return cycle.parcel_id === unit.id && fields &&
            typeof fields.start === 'string' && fields.start <= text(row.application_date) &&
            (!fields.end || text(fields.end) >= text(row.application_date))
        })
        const plot = plots?.find(plot => plot.id === unit.id)
        const fields = active.length === 1 ? active[0].fields as Row : undefined
        parcels.push(join(unit.name, fields?.crop || 'Coltura non determinata',
          'Parcella dichiarativa ' + (fields?.declarativeParcel || 'non registrata'),
          plot?.cadastral_municipality, plot?.sheet && 'Foglio ' + plot.sheet,
          plot?.parcel && 'Particella ' + plot.parcel, plot?.subparcel && 'Subalterno ' + plot.subparcel,
          (!plot?.sheet || !plot?.parcel) && 'Catasto incompleto',
          fields?.nitrates || 'Zona nitrati non determinata'))
        if (active.length === 1) return active[0].cultivated_ha
        if (active.length === 0) return plots?.find(plot => plot.id === unit.id)?.area_ha
        return null
      })
      const applied = recordedFertilizationArea(row) ?? operationAreas.get(row.notebook_operation_id)
      const hectares = applied != null
        ? applied / 10000
        : areas.length && areas.every(area => typeof area === 'number' && Number.isFinite(area) && area > 0)
          ? areas.reduce<number>((total, area) => total + Number(area), 0)
          : null
      const quantity = typeof row.dosage === 'number' && row.dosage_unit === 'g'
        ? `${row.dosage / 1000} kg` : [row.dosage,row.dosage_unit].filter(value => value != null).join(' ')
      const title = (label: string, value: unknown) => value == null ? label + ' non registrato' : label + ' ' + value + '%'
      return [text(row.application_date), parcels.join(' | ') || 'Appezzamento non registrato', text(row.fertilizer_name),
        join(title('N', row.nitrogen_n), title('P', row.phosphorus_p), title('K', row.potassium_k),
          quantity, hectares == null ? 'Superficie non disponibile' : hectares + ' ha' + (applied != null ? '' : ' (unità produttive)'))]
    }),
  })
  if (sra01) sections.push({
    title: 'Acqua e irrigazione - operazioni registrate',
    rows: (operations ?? []).filter(row => row.operation === 'Irrigazioni' && within(row.occurred_on,period)).map(row => {
      const details = (row.details ?? {}) as Row
      return [text(row.occurred_on),Array.isArray(row.parcel_ids) ? row.parcel_ids.map(id => plotNames.get(id) ?? id).join(', ') : '',
        text(details.method || row.operation),join(
          bbchCode(details.bbchStage) && 'BBCH '+bbchCode(details.bbchStage),
          printPartialAreas && partialAreaText(details),
          details.effectiveAreaSqm!=null && 'Superficie effettiva '+details.effectiveAreaSqm+' m²',
          printWater && details.waterRate != null && `${details.waterRate} m³/ha`,
          printWater && details.waterTotal != null && `${details.waterTotal} m³`,
          details.localized && 'Irrigazione localizzata',
          details.until && 'Fino al ' + details.until,
          details.frequency && 'Frequenza media ' + details.frequency,
          row.notes,
        )]
    }),
  })
  if (sra01) sections.splice(1,0,{
    title:'SQNPI e riferimenti documentali',
    rows:(documents??[]).filter(row=>(text(row.reference).startsWith('certification/')
      ? row.reference === 'certification/sqnpi'
      : /\bSQNPI\b/i.test(join(row.title,row.category))) &&
      (!row.valid_from || !period.to || text(row.valid_from)<=period.to) &&
      (!row.valid_until || !period.from || text(row.valid_until)>=period.from) &&
      (!row.campaign || ((!period.from||text(row.campaign)>=period.from.slice(0,4))
        && (!period.to||text(row.campaign)<=period.to.slice(0,4)))))
      .map(row=>[text(row.valid_from),'',text(row.title),join(row.category,row.campaign,row.valid_until&&'Valido fino al '+row.valid_until)]),
  })
  return { sections, sources }
}
