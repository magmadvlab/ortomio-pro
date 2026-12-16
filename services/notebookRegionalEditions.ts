import type {SavedTemplate} from './notebookDossierReview'

// Windows for the reviewed snapshots only, not statutory effective dates.
export const regionalEditions=[
 {regione:'Emilia-Romagna',coltura:'Melo',campagna:2026,versione:'DPI 2026 ER · Melo p.8 · DD 3130',
  dal:'2026-02-16',al:'2026-12-31',fonte:'https://agricoltura.regione.emilia-romagna.it/produzioni-agroalimentari/agricoltura-sostenibile/agricoltura-integrata/Collezione-dpi/dpi_2026/norme-tecniche-di-coltura/arboree/frutticole/nta-melo-2026.pdf/@@download/file#page=8',standard:80,increment:60},
 {regione:'Piemonte',coltura:'Melo',campagna:2026,versione:'DPI 2026 Piemonte · Melo p.71 · v07',
  dal:'2026-08-17',al:'2026-12-31',fonte:'https://www.regione.piemonte.it/web/sites/default/files/media/documenti/2026-08/dpi_regione_piemonte_2026_-_v07_17082026.pdf#page=71',standard:75,increment:45}
]
type Model=SavedTemplate['model']
export function regionalEdition(m:Model){
 const candidates=regionalEditions.filter(r=>r.versione===m.versione||r.fonte===m.fonte)
 if(!candidates.length)return
 const r=candidates[0]
 if(candidates.length!==1||m.profilo!=='Produzione integrata'||m.regione!==r.regione||m.campagna!==r.campagna||
    m.coltura.toLowerCase()!==r.coltura.toLowerCase()||r.fonte!==m.fonte||r.versione!==m.versione||m.dal!==r.dal||m.al!==r.al)
   throw Error('Disciplinare incompatibile')
 return r
}
export function regionalScreen(m:Model,at:string){
 const r=regionalEdition(m)
 if(!r)return m.profilo==='Produzione integrata'?['Modello manuale, regole regionali non verificate automaticamente']:[]
 if(at<r.dal||at>r.al)throw Error('Edizione fuori periodo')
 const v=m.misure??{}
 const notes=[r.versione+' · scheda azoto per melo in produzione, riscontrare analisi, incrementi e decrementi con il piano.']
 if(v.deroga!==0||v.inProduzione!==1||v.resaTHa==null||!Number.isFinite(v.resaTHa)||v.resaTHa<32||v.resaTHa>48){
   return notes.concat('Situazione standard non dimostrata. Verificare fase, resa e deroghe senza applicare la dose standard.')
 }
 notes.push('Riferimento standard '+r.standard+' kg N/ha. Incremento massimo documentabile '+r.increment+' kg N/ha.')
 const n=v.azotoPianoKgHa
 if(n==null||!Number.isFinite(n)||n<0)return notes.concat('Azoto del piano non verificabile')
 return notes.concat('Piano '+n+' kg N/ha · '+(n>r.standard+r.increment?'oltre standard e incremento massimo':n===r.standard?'pari allo standard':n>r.standard?'incremento da giustificare':'verificare decrementi'))
}
