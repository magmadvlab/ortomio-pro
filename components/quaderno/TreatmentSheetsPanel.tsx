'use client'

import {readNotebookSettings} from '@/services/notebookSettings'
import {planClient} from './PlanList'
import {useState} from 'react'
import type {TreatmentSheets} from '@/services/notebookTreatmentSheets'

export function TreatmentSheetsPanel({sheets,garden}:{sheets:TreatmentSheets;garden:string}){
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState(false)
  async function download(){
    setBusy(true);setError(false)
    try{
      const [{jsPDF},settings]=await Promise.all([import('jspdf'),readNotebookSettings(planClient(),garden,true)])
      const pdf=new jsPDF()
      for(const [index,section] of sheets.sections.entries()){
        if(index)pdf.addPage()
        let y=18
        function line(value:string,size:number){
          pdf.setFontSize(size)
          for(const part of pdf.splitTextToSize(value,178)){
            if(y>278){pdf.addPage();y=18}
            pdf.text(part,16,y);y+=size*0.48
          }
          y+=2
        }
        line(section.title,16);line(sheets.source,11);line('ID '+sheets.id,9)
        for(const [label,value,preference] of section.rows){
          if(preference==='water' && !settings.print_water)continue
          if(preference==='partialAreas' && !settings.print_partial_areas)continue
          line(label+' · '+value,11)
        }
      }
      pdf.save('schede-trattamento-'+sheets.id+'.pdf')
    }catch{setError(true)}finally{setBusy(false)}
  }
  return <details className="my-3 rounded-xl border p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Schede di prescrizione e preparazione</summary>
    <p className="my-2">{sheets.source}</p>
    <div className="grid gap-4 md:grid-cols-2">{sheets.sections.map(section=><section key={section.title} aria-label={section.title}>
      <h4 className="font-semibold">{section.title}</h4>
      <dl>{section.rows.map(([label,value])=><div className="py-1" key={label}><dt>{label}</dt><dd className="font-medium">{value}</dd></div>)}</dl>
    </section>)}</div>
    <button className="mt-2 underline" disabled={busy} onClick={download} type="button">Scarica le due schede in PDF</button>
    {error&&<p role="alert">PDF non generato. Riprova.</p>}
  </details>
}
