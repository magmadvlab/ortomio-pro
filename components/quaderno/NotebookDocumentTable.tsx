'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { documentViews, documentView, validDuringYear, type DocumentView } from '@/services/notebookDocumentViews'
import { notebookHref } from '@/services/workspaceNavigation'
import { directoryTab, targetHref, type DocumentTarget } from '@/services/notebookDirectory'
import type { NotebookEntry } from '@/services/campaignNotebookService'
import { control, secondary } from './FarmProfileForm'

type FileRow = {source_garden?:string;id:string; title:string; category:string; campaign:number; created_at:string; valid_from?:string|null; valid_until:string|null; company_document?:boolean}
export type DocumentAssociation = DocumentTarget & { document_id:string }

export function NotebookDocumentTable({docs, associations, garden, year, entries, endpoint, actions, create, ready}: {
  docs: FileRow[]; associations: DocumentAssociation[]; garden:string; year:number; entries:NotebookEntry[]
  endpoint:string; actions:(id:string)=>ReactNode; create?:()=>void; ready:boolean
}) {
  const [view,setView] = useState<DocumentView>('company')
  const [filters,setFilters] = useState({description:'',type:'',uploaded:'',valid:''})
  const byDocument = new Map<string, DocumentAssociation[]>()
  for (const target of associations) {
    const group = byDocument.get(target.document_id) ?? []
    group.push(target)
    byDocument.set(target.document_id, group)
  }
  const eligible = docs.filter(doc => view === 'company'
    ? doc.company_document || byDocument.get(doc.id)?.some(target => documentView(target) === 'company')
    : !doc.company_document && byDocument.get(doc.id)?.some(target => documentView(target) === view))
  const visible = eligible.filter(doc =>
    doc.title.toLocaleLowerCase('it').includes(filters.description.toLocaleLowerCase('it')) &&
    (!filters.type || filters.type === doc.category) &&
    (!filters.uploaded || filters.uploaded === doc.created_at.slice(0,4)) &&
    validDuringYear(filters.valid, doc.valid_from, doc.valid_until))
  const years = [...new Set([String(year), ...docs.flatMap(doc => [doc.created_at,doc.valid_from,doc.valid_until].flatMap(date => date ? [date.slice(0,4)] : []))])].sort()
  const unclassified = docs.filter(doc => !doc.company_document && !byDocument.has(doc.id))
  return <section className="space-y-4">
    <nav aria-label="Viste gestione documenti" className="flex flex-wrap gap-2">
      {documentViews.map(([key,label]) => <button key={key} type="button" className={secondary}
        aria-pressed={key===view} onClick={()=>{setView(key);setFilters({description:'',type:'',uploaded:'',valid:''})}}>{label}</button>)}
      {create && <button type="button" className={secondary} onClick={()=>{setView('company');create()}}>Nuovo documento azienda</button>}
    </nav>
    <form data-notebook-filters key={view} className="flex flex-wrap items-end gap-3" onSubmit={event=>{
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      setFilters({description:String(fields.get('description')).trim(),type:String(fields.get('type')),
        uploaded:String(fields.get('uploaded')),valid:String(fields.get('valid'))})
    }}>
      <label>Descrizione<input name="description" className={control}/></label>
      <label>Tipo<select name="type" className={control}><option value="">Qualsiasi</option>
        {[...new Set(eligible.map(doc=>doc.category))].sort().map(type=><option key={type}>{type}</option>)}</select></label>
      <label>Caricato nell’anno<select name="uploaded" className={control}><option value="">Qualsiasi</option>
        {years.map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Valido nell’anno<input name="valid" type="number" min={1900} max={2200} placeholder="Qualsiasi" className={control}/></label>
      <button className={secondary}>Filtra tabella</button>
    </form>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm">
      <thead><tr>{['Descrizione','Collegato a','Rintraccia','Validità dal','Validità al','Scarica file','Tipo documento'].map(label=>
        <th key={label} scope="col" className="border-b p-2">{label}</th>)}</tr></thead>
      <tbody>{visible.map(doc=>{
        const targets = (byDocument.get(doc.id) ?? []).filter(target=>documentView(target)===view)
        return <tr key={doc.id} className="border-b align-top">
          <td className="p-2">{doc.title}{doc.source_garden? <Link className="ml-2 underline" href={notebookHref({garden:doc.source_garden,year:doc.campaign,tab:directoryTab,detail:'documents:'+doc.id})}>Apri fascicolo di origine</Link>:actions(doc.id)}</td>
          <td className="p-2">{targets.map(target=>target.label).join(', ') || (doc.company_document ? 'Azienda' : 'Da classificare')}</td>
          <td className="p-2">{targets.map(target=>{
            const href=targetHref(garden,year,target,entries)
            return href && <Link className="block underline" key={href} href={href}>Apri {target.label}</Link>
          })}</td>
          <td className="p-2">{doc.valid_from || '—'}</td><td className="p-2">{doc.valid_until || '—'}</td>
          <td className="p-2"><a className="underline" href={(doc.source_garden?'/api/quaderno/documents?garden='+doc.source_garden:endpoint)+'&id='+doc.id} aria-label={'Scarica '+doc.title}>Scarica</a></td>
          <td className="p-2">{doc.category}</td>
        </tr>
      })}{!visible.length && <tr><td className="p-3" colSpan={7}>{ready?'Nessun documento per i filtri selezionati.':'Caricamento dei documenti…'}</td></tr>}</tbody>
    </table></div>
    {view==='company' && !!unclassified.length && <details>
      <summary>Documenti precedenti senza collegamento ({unclassified.length})</summary>
      <ul>{unclassified.map(doc=><li key={doc.id} className="p-2">
        <a className="underline" href={(doc.source_garden?'/api/quaderno/documents?garden='+doc.source_garden:endpoint)+'&id='+doc.id}>{doc.title}</a>{actions(doc.id)}
      </li>)}</ul>
    </details>}
  </section>
}
