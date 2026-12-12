import {useState} from 'react'
import {availableBalance,type seasonSummary} from '@/services/seasonMemory'
import {formatAmount} from '@/services/rowAdvice'

const fields=[
  ['initial','Disponibilità iniziale da analisi (kg)'],
  ['fraction','Quota disponibile degli apporti (%)'],
  ['removed','Asportazioni documentate (kg)'],
  ['losses','Altre perdite stimate (kg)'],
  ['demand','Fabbisogno del ciclo successivo (kg)']
] as const

export function SeasonBudget({summary,from}:{summary:ReturnType<typeof seasonSummary>;from:string}){
  const [values,setValues]=useState<Record<string,string>>({})
  const [element,setElement]=useState<'N'|'P'|'K'>('N')
  const number=(field:string)=>values[field]?Number(values[field]):NaN
  const result=values.date&&values.date<=from&&number('depth')>0&&values.analysis?.trim()?
    availableBalance({supplied:summary[element],initial:number('initial'),fraction:number('fraction'),
      removed:number('removed'),losses:number('losses'),demand:number('demand')}):null
  return <details className="my-3 rounded-lg border bg-white p-3">
    <summary className="cursor-pointer">Simula la disponibilità per il ciclo successivo</summary>
    <p className="my-2">Usa la stessa superficie e lo stesso elemento. Inserisci kg totali, non kg/ha o ossidi. Verifica che il periodo tra analisi e inizio ciclo sia coperto. Ipotesi temporanee, escluse dai registri e dall’esportazione.</p>
    <label>Elemento<select className="block rounded border p-2" value={element} onChange={e=>{
      setValues({});setElement(e.target.value as typeof element)
    }}>{(['N','P','K'] as const).map(el=><option key={el}>{el}</option>)}</select></label>
    {summary[element]==null?<p>Titoli o apporti insufficienti. Saldo non calcolabile.</p>:<>
      <p>Apporti registrati · {formatAmount(summary[element])} kg di {element}</p>
      {([['analysis','Riferimento analisi'],['date','Data analisi iniziale'],['depth','Profondità (cm)'],...fields] as const)
        .map(([key,label])=><label key={key} className="mt-2 block">{label}
          <input type={key==='date'?'date':key==='analysis'?'text':'number'} className="block w-full rounded border p-2"
            step={key==='date'?1:'any'} min={key==='date'?undefined:0} max={key==='date'?from:key==='fraction'?100:undefined}
            value={values[key]??''} onChange={e=>setValues({...values,[key]:e.target.value})}/>
        </label>)}
      <p className="mt-2" role="status">{result?
        'Saldo stimato '+formatAmount(result.balance)+' kg · fabbisogno ancora da coprire '+formatAmount(result.gap)+' kg di '+element+'. Verifica con il tecnico prima di dosare il prodotto.':
        'Completa i dati e controlla la data dell’analisi per stimare il saldo.'}</p>
    </>}
  </details>
}
