import {useState} from 'react'
import {plantBalance,type BalanceEntry} from '@/services/plantBalance'

export function PlantBalance({entries}:{entries:BalanceEntry[]}) {
  const [from,setFrom]=useState('')
  const [to,setTo]=useState('')
  const {groups,missing,work,npk}=plantBalance(entries,from,to)
  if(!entries.length)return null
  return <details className="my-3 rounded-lg border p-3">
    <summary className="cursor-pointer font-semibold">Apporti e lavorazioni della pianta</summary>
    <p className="my-2 text-sm">Solo le operazioni individuali. I totali del filare sono esclusi. Le quote stimate non misurano l’assorbimento.</p>
    <div className="flex flex-wrap gap-3">
      <label>Dal <input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label>
      <label>Al <input type="date" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label>
    </div>
    {from&&to&&from>to?<p role="alert">Controlla le date.</p>:<>
      <ul className="my-2">{groups.map((g,i)=><li key={i}>
        {[g.label,g.product,g.origin].filter(Boolean).join(' · ')} · <strong>{g.amount.toLocaleString('it-IT',{maximumFractionDigits:6})} {g.unit}</strong>
      </li>)}</ul>
      {npk.length>0&&<p>Apporti stimati · {npk.map(({name,kg})=>name+' '+(kg===null?'dati incompleti':kg.toLocaleString('it-IT',{maximumFractionDigits:8})+' kg')).join(' · ')}</p>}
      <p>Lavorazioni individuali · {work}</p>
      {missing>0&&<p>Apporti esclusi per dose relativa o dati incompleti · {missing}</p>}
    </>}
  </details>
}
