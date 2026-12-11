'use client'

import { useEffect, useRef, useState } from 'react'
import {campaignCalendars,type CampaignStart} from '@/services/notebookCampaign'
import { readNotebookSettings, type NotebookSettings } from '@/services/notebookSettings'
import { planClient } from './PlanList'
import { FarmDispatchNotes } from './FarmDispatchNotes'
import { primary, secondary } from './FarmProfileForm'

export function NotebookSettingsPanel({garden,gardenName,readOnly,onCalendar,onSheets,onStockThreshold}: {garden:string;gardenName:string;readOnly:boolean;onStockThreshold:(threshold:number)=>void;onCalendar:(start:CampaignStart)=>void;onSheets:(value:boolean)=>void}) {
  const [tolerance,setTolerance]=useState('')
  const [residue,setResidue]=useState('')
  const [values,setValues] = useState<NotebookSettings>()
  const [saved,setSaved] = useState<NotebookSettings>()
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [busy,setBusy] = useState(false)
  const [revision,retry] = useState(0)
  const saving = useRef(false)
  useEffect(()=>{
    let current=true
    async function load(){
      const settings=await readNotebookSettings(planClient(),garden)
      if(current){setValues(settings);setSaved(settings);setTolerance(String(settings.graphic_area_tolerance));setResidue(String(settings.stock_residue_threshold))}
    }
    void load().catch(()=>{if(current)setError('Impossibile leggere le impostazioni del Quaderno.')})
    return ()=>{current=false}
  },[garden,revision])

  const changed=values&&saved&&(Number(residue)!==saved.stock_residue_threshold || Number(tolerance)!==saved.graphic_area_tolerance || values.automatic_unit_codes!==saved.automatic_unit_codes || values.suggest_phyto_dose!==saved.suggest_phyto_dose || values.show_treatment_sheets!==saved.show_treatment_sheets || values.print_npk!==saved.print_npk || values.campaign_start!==saved.campaign_start || values.print_areas!==saved.print_areas || values.print_water!==saved.print_water ||
    values.sqnpi_sra01_heading!==saved.sqnpi_sra01_heading)
  async function save(){
    if(!values||!changed||readOnly||saving.current)return
    saving.current=true
    setBusy(true);setError('');setNotice('')
    try {
      const {error}=await planClient().from('notebook_settings').upsert({garden_id:garden,...values,stock_residue_threshold:Number(residue),graphic_area_tolerance:Number(tolerance)})
      if(error)throw error
      onStockThreshold(Number(residue))
      onSheets(values.show_treatment_sheets)
      onCalendar(values.campaign_start)
      setSaved({...values,stock_residue_threshold:Number(residue),graphic_area_tolerance:Number(tolerance)})
      setNotice('Impostazioni salvate.')
    } catch {setError('Impossibile salvare le impostazioni. Riprova.')}
    finally {saving.current=false;setBusy(false)}
  }
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Impostazioni del Quaderno</h2>
    <p className="text-sm">Orto selezionato · {gardenName}</p>
    {readOnly&&<p className="text-sm">Orto archiviato. Le impostazioni sono consultabili.</p>}
    {error&&<p role="alert">{error} {!values&&<button className={secondary} onClick={()=>{setError('');retry(n=>n+1)}}>Riprova</button>}</p>}
    {notice&&<p role="status">{notice}</p>}
    {!values&&!error&&<p role="status">Caricamento delle impostazioni…</p>}
    {values&&<form className="space-y-4" onSubmit={event=>{event.preventDefault();void save()}}>
      <label className="block">Calendario della campagna<select disabled={readOnly||busy} value={values.campaign_start}
        onChange={event=>{setNotice('');setValues({...values,campaign_start:event.target.value as CampaignStart})}}>
        {Object.entries(campaignCalendars).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      <p className="text-sm">La campagna prende il nome dall’anno in cui termina. I DDT seguono l’anno della data di emissione.</p>
      <label className="block">Azzera le giacenze residue fino a
        <input type="number" min="0" step="any" required disabled={readOnly||busy}
          value={residue} onChange={event=>{setNotice('');setResidue(event.target.value)}}/>
      </label>
      <p className="text-sm">La soglia è inclusiva e vale per ogni lotto, nella sua unità di misura. Con 0 visualizzi il saldo esatto.</p>
      <label className="block">Tolleranza sulle superfici grafiche (%)
        <input type="number" min="0" max="100" step="0.01" required disabled={readOnly||busy}
          value={tolerance} onChange={event=>{setNotice('');setTolerance(event.target.value)}}/>
      </label>
      <label className="block">Numerazione delle unità produttive<select disabled={readOnly||busy}
        value={values.automatic_unit_codes?'automatic':'custom'}
        onChange={event=>{setNotice('');setValues({...values,automatic_unit_codes:event.target.value==='automatic'})}}>
        <option value="automatic">Automatica</option><option value="custom">Personalizzata</option>
      </select></label>
      <label className="block"><input type="checkbox" checked={values.suggest_phyto_dose} disabled={readOnly||busy}
        onChange={event=>{setNotice('');setValues({...values,suggest_phyto_dose:event.target.checked})}}/>
        {' '}Proponi la dose per ettaro registrata nel prodotto fitosanitario</label>
      <fieldset className="space-y-3 rounded-xl border p-4" disabled={readOnly||busy}>
        <legend className="px-1 font-semibold">Stampe</legend>
        <label className="block"><input type="checkbox" checked={values.show_treatment_sheets}
          onChange={event=>{setNotice('');setValues({...values,show_treatment_sheets:event.target.checked})}}/>
          {' '}Mostra le schede di prescrizione e preparazione nel registro trattamenti</label>
        <label className="block"><input type="checkbox" checked={values.print_npk}
          onChange={event=>{setNotice('');setValues({...values,print_npk:event.target.checked})}}/>
          {' '}Includi gli apporti di azoto, fosforo e potassio per ettaro nelle stampe delle concimazioni</label>
        <label className="block"><input type="checkbox" checked={values.print_areas}
          onChange={event=>{setNotice('');setValues({...values,print_areas:event.target.checked})}}/>
          {' '}Includi il riepilogo delle superfici nel PDF del Quaderno e nei prospetti Piemonte e Lombardia</label>
        <label className="block"><input type="checkbox" checked={values.print_water}
          onChange={event=>{setNotice('');setValues({...values,print_water:event.target.checked})}}/>
          {' '}Includi i volumi d’acqua nel registro delle operazioni nei PDF</label>
        <label className="block"><input type="checkbox" checked={values.sqnpi_sra01_heading}
          onChange={event=>{setNotice('');setValues({...values,sqnpi_sra01_heading:event.target.checked})}}/>
          {' '}Aggiungi l’intestazione SRA01 / ACA01 – Produzione integrata al prospetto SQNPI</label>
      </fieldset>
      {!readOnly&&<button className={primary} disabled={busy||!changed}>Salva impostazioni</button>}
    </form>}
    <FarmDispatchNotes garden={garden} readOnly={readOnly}/>
  </section>
}
