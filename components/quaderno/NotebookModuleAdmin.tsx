'use client'
import {useState} from 'react'

export function NotebookModuleAdmin(){
  const [busy,setBusy]=useState(false)
  const [result,setResult]=useState('')
  return <details className="rounded-lg bg-white p-5 shadow">
    <summary className="cursor-pointer font-semibold">Quaderno · PRO e PRO Avanzato</summary>
    <p className="my-3 text-sm">Attiva il dossier avanzato solo per una licenza concordata e incassata. Ripeti per ogni orto dell’azienda. Nessun addebito. Alla scadenza resta PRO.</p>
    <form className="grid gap-3" onChange={()=>setResult('')} onSubmit={async e=>{
      e.preventDefault()
      if(busy)return
      const form=new FormData(e.currentTarget)
      const enabled=form.get('plan')==='advanced'
      const externalReference=String(form.get('reference')||'').trim()
      if(enabled&&!externalReference){setResult('Indica la fattura pagata.');return}
      setBusy(true)
      try{
        const res=await fetch('/api/organizations/billing',{method:'PATCH',credentials:'include',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action:'set_notebook_module',organizationId:form.get('org'),gardenId:form.get('garden'),enabled,externalReference})})
        setResult(res.ok?(enabled?'Modulo avanzato attivo.':'Modulo disattivato. Storico conservato.'):'Aggiornamento rifiutato. Verifica proprietà, permessi, riferimento e validità del pagamento.')
      }catch{setResult('Risposta non disponibile. Riprova con gli stessi dati.')}
      finally{setBusy(false)}
    }}>
      <fieldset disabled={busy} className="grid gap-3 md:grid-cols-2">
        <label>ID organizzazione<input className="block w-full rounded border p-2" required name="org"/></label>
        <label>ID orto<input className="block w-full rounded border p-2" required name="garden"/></label>
        <label>Piano<select required className="block w-full rounded border p-2" name="plan" defaultValue=""><option value="">Scegli</option><option value="advanced">PRO Avanzato</option><option value="base">PRO · disattiva estensione</option></select></label>
        <label>Riferimento fattura per l’attivazione<input className="block w-full rounded border p-2" name="reference"/></label>
        <button className="rounded bg-emerald-800 p-2 text-white">Applica piano all’orto</button>
      </fieldset>
      <p role="status">{result}</p>
    </form>
  </details>
}
