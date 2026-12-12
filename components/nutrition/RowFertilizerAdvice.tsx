'use client'
import {SeasonMemory} from '@/components/quaderno/SeasonMemory'
import {useEffect,useState} from 'react'
import {useStorage} from '@/packages/core/hooks/useStorage'
import {advancedNutritionService} from '@/services/advancedNutritionService'
import {getMasterSheetSync} from '@/services/plantMasterService'
import {calculateNutrientNeeds} from '@/logic/nutrientEngine'
import {fertilizerAmount,formatAmount as fmt,localDay,methods,positive,rowGeometry,suitableProducts,type Focus} from '@/services/rowAdvice'
import type {Garden,FieldRow} from '@/types'
import type {FertilizerProduct,NutritionTreatment} from '@/types/nutrition'

const aims={N:'azotato',P:'fosfatico',K:'potassico'}
const units={kg_per_ha:'kg/ha',g_per_sqm:'g/m²',ml_per_liter:'ml/L',l_per_ha:'L/ha'}
const input='mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2'

function proposal(row:FieldRow,garden:Garden,day:string){
  const sheet=row.cultivar && getMasterSheetSync(row.cultivar)
  const days=row.plantedDate ? Math.floor((Date.parse(day)-Date.parse(row.plantedDate.slice(0,10)))/86400000) : NaN
  if(!sheet || !Number.isFinite(days)||days<1 || !['FRUITING','LEAFY','ROOT','LEGUME'].includes(sheet.nutrientCategory??''))return
  const advice=calculateNutrientNeeds(sheet,days,garden.soilType)
  return advice
}

export function RowFertilizerAdvice({garden,plan}:{garden:Garden;plan:(t:Partial<NutritionTreatment>)=>void}){
  const {storageProvider}=useStorage()
  const [rows,setRows]=useState<FieldRow[]>([])
  const [products,setProducts]=useState<FertilizerProduct[]>([])
  const [problem,setProblem]=useState('')
  const [selection,setSelection]=useState<Record<string,string>>({})
  const [focus,setFocus]=useState<Focus|''>('')
  const [productId,setProductId]=useState('')
  const [mix,setMix]=useState('')
  useEffect(()=>{
    let live=true
    Promise.all([storageProvider.getFieldRows(garden.id),advancedNutritionService.getFertilizerProducts(garden.id)])
      .then(([fields,catalog])=>{
        if(!live)return
        setRows(fields.filter(r=>r.gardenId===garden.id&&r.isActive!==false))
        setProducts(catalog.filter(p=>p.gardenId===garden.id))
      }).catch(()=>{if(live)setProblem('Impossibile leggere i filari. Riprova.')})
    return ()=>{live=false}
  },[garden.id,storageProvider])
  const day=localDay()
  const chosen=rows.filter(r=>Object.hasOwn(selection,r.id))
  const area=chosen.reduce((n,r)=>n+Number(selection[r.id]),0)
  const valid=chosen.length>0&&chosen.every(r=>positive(+selection[r.id]))
  const advice=chosen.map(row=>proposal(row,garden,day))
  const automatic=advice[0]?.elementFocus
  const target=focus || (automatic&&automatic in aims && advice.every(a=>a?.elementFocus===automatic)?automatic as Focus:'')
  const candidates=target?suitableProducts(products,target,day):[]
  const product=productId?candidates.find(p=>p.id===productId):candidates.length===1?candidates[0]:undefined
  const quantity=product&&valid?fertilizerAmount(product,area,Number(mix)):null
  return <details className="mb-5 rounded-xl border bg-white p-4 text-slate-900">
    <summary className="cursor-pointer font-semibold">Quale fertilizzante usare sui filari</summary>
    <div className="mt-4 space-y-3 text-sm">
      <p>Seleziona i filari interessati e verifica la superficie effettiva. La fase stimata dalla data di impianto orienta la scelta. Verifica terreno, analisi, apporti precedenti ed etichetta prima di pianificare.</p>
      <SeasonMemory garden={garden.id}/>
      {!rows.length&&<p>{problem||'Nessun filare disponibile. Controlla Terreni.'}</p>}
      {rows.map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <label><input type="checkbox" checked={Object.hasOwn(selection,r.id)} onChange={e=>{
          const next={...selection}
          if(e.target.checked)next[r.id]=String(rowGeometry(r).area||'')
          else delete next[r.id]
          setSelection(next);setProductId('');setFocus('');setMix('')
        }}/> {r.name} · {r.cultivar||'Coltura non indicata'}</label>
        {Object.hasOwn(selection,r.id)&&<label>m² trattati · {r.name}<input className={input} type="number" step="any" min="0"
          value={selection[r.id]} onChange={e=>{setSelection({...selection,[r.id]:e.target.value});setMix('')}}/></label>}
      </div>)}
      {!!chosen.length&&<>
        <strong className="block">Filari selezionati {chosen.length} · {valid?fmt(area)+' m²':'Completa le superfici'}</strong>
        <label className="block">Elemento da integrare secondo il piano nutrizionale
          <select className={input} value={focus} onChange={e=>{setFocus(e.target.value as Focus|'');setProductId('')}}>
            <option value="">Stima da coltura e fase</option><option value="N">Azoto</option><option value="P">Fosforo</option><option value="K">Potassio</option>
          </select>
        </label>
        {!target?<p>Nessun fabbisogno comune determinabile. Verifica coltura e data di impianto, separa le fasi diverse o indica l’elemento dal piano.</p>:<>
          <p>Tipo da valutare · concime <strong>{aims[target]}</strong>. {focus?'Elemento indicato manualmente.':'Stima per coltura e fase, da verificare.'}</p>
          {!candidates.length?<p>Nessun prodotto con titolo e dose utilizzabili. Verifica le schede in Prodotti.</p>:
            <label className="block">Prodotto con titolo dichiarato
              <select className={input} value={product?.id??''} onChange={e=>setProductId(e.target.value)}>
                <option value="">Scegli una scheda</option>
                {candidates.map(p=><option key={p.id} value={p.id}>{p.name} · {methods[p.applicationMethod]}</option>)}
              </select>
            </label>}
        </>}
        {product&&<>
          <p>{methods[product.applicationMethod]} · Dose della scheda {fmt(product.recommendedDosage)} {units[product.dosageUnit]}</p>
          {product.dosageUnit==='ml_per_liter'&&<label className="block">Miscela totale (L)<input className={input} type="number" min="0" value={mix} onChange={e=>setMix(e.target.value)}/></label>}
          {quantity&&<div className="space-y-2 rounded-xl bg-emerald-50 p-4">
            <strong>Totale proposto {fmt(quantity.value)} {quantity.unit} di {product.name}</strong>
            <p>Distribuzione proporzionale alla superficie. Apri una proposta per filare e controllala prima di salvare.</p>
            {chosen.map(r=>{
              const sqm=+selection[r.id]
              const mixtureLiters=product.dosageUnit==='ml_per_liter'?Number(mix)*sqm/area:undefined
              return <div key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>{r.name} · {fmt(sqm)} m² · {fmt(quantity.value*sqm/area)} {quantity.unit}</span>
                <button className="rounded-lg bg-emerald-900 px-3 py-2 text-white" onClick={()=>plan({
                  fieldRowId:r.id,productId:product.id,productName:product.name,treatmentType:'fertilization',
                  actualCoverage:sqm,mixtureLiters,dosage:product.recommendedDosage,dosageUnit:product.dosageUnit,
                  applicationMethod:product.applicationMethod,notes:r.name+' · '+methods[product.applicationMethod]
                })}>Pianifica per {r.name}</button>
              </div>
            })}
          </div>}
        </>}
      </>}
    </div>
  </details>
}
