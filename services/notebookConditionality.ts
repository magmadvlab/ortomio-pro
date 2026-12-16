import sources from '../data/notebookSources.json'
import type {reviewDossier} from './notebookDossierReview'

const groups={
 BCAA:['Prati permanenti','Zone umide e torbiere','Bruciatura stoppie','Fasce tampone','Erosione e lavorazioni','Copertura del suolo','Rotazione o diversificazione','Paesaggio e siepi','Prati sensibili'],
 CGO:['Acqua e prelievi','Nitrati','Avifauna','Habitat','Sicurezza e tracciabilità','Sostanze in allevamento','Impiego fitosanitari','Uso sostenibile','Vitelli','Suini','Animali allevati']
}
const items=Object.entries(groups).flatMap(([group,labels])=>labels.map((label,i)=>({code:group+(i+1),voce:group+' '+(i+1)+' · '+label})))
const attachments=['Domanda geospaziale','Atto territoriale e deroghe','Impegni pertinenti','Certificazione BIO o SQNPI se invocata']
export const ageaModel={
 versione:'AGEA IO 78/2026 · prot. 0069546',fonte:sources[12].url,dal:'2026-08-31',al:'2026-12-31',
 misure:{ammissibileHa:null,agricolaHa:null,...Object.fromEntries(items.map(i=>[i.code,null]))},
 requisiti:[...items.map(i=>i.voce),...attachments].map(voce=>({voce,categoria:'Altra prova',riferimento:''}))
}
export function conditionalityReport({m,checks}:ReturnType<typeof reviewDossier>,at:string){
 if(m.profilo!=='Condizionalità'||m.campagna!==2026||m.versione!==ageaModel.versione||m.fonte!==ageaModel.fonte||
   m.dal!==ageaModel.dal||m.al!==ageaModel.al||at<m.dal||at>m.al)throw Error('Modello AGEA non applicabile')
 const {ammissibileHa:a,agricolaHa:b}=m.misure??{}
 const coherent=a!=null&&b!=null&&Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>=a
 return ageaModel.requisiti.map(({voce})=>{
   const code=items.find(i=>i.voce===voce)?.code
   const flag=code?m.misure?.[code]:null
   const matches=checks.filter(c=>c.voce===voce)
   const scope=!code?'Allegato di supporto':flag===1?'Applicabile dichiarato':flag===0?'Esclusione da motivare':'Applicabilità da definire'
   const note=!code?'Verificare pertinenza e contenuto':!coherent?'Superfici da verificare':
     a<=10?'Verificare esenzione controlli e sanzioni SIGC, impegni pertinenti separati':
     code==='BCAA7'&&b<=30?'Verificare esenzione specifica BCAA7':'Verificare obbligo e deroghe territoriali'
   return [voce,scope,note,matches.length===0?'Voce omessa':matches.length>1?'Riferimenti ambigui':matches[0].esito,
      matches.map(c=>[c.categoria,c.riferimento,c.ids].join(' ')).join(' / ')]
 })
}
export async function conditionalityPdf(result:ReturnType<typeof reviewDossier>,at:string,garden:string,plot:string){
 const rows=conditionalityReport(result,at)
 const {m}=result
 const [{jsPDF},{autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])
 const doc=new jsPDF({orientation:'landscape'})
 doc.setFontSize(11)
 doc.text('Condizionalità - '+m.versione+' / '+at,14,12)
 doc.setFontSize(9)
 doc.text([garden+' / '+plot+' / '+m.regione,
   'Domanda aziendale (ha) - ammissibile '+(m.misure?.ammissibileHa??'-')+' / agricola '+(m.misure?.agricolaHa??'-'),
   'Riscontro documentale. Verificare anche la disciplina di settore e le condizioni delle singole unità BIO e SQNPI.'],14,18)
 autoTable(doc,{startY:32,head:[['Prospetto','Ambito','Controlli','Prova','Riferimenti e ID']],styles:{fontSize:8},columnStyles:{0:{cellWidth:52},1:{cellWidth:40},2:{cellWidth:76},3:{cellWidth:42}},
    body:[['Fonte',m.coltura,m.fonte,m.dal,m.al],...rows,...result.checks.filter(c=>!ageaModel.requisiti.some(r=>r.voce===c.voce)).map(c=>[c.voce,'Aggiunta',c.categoria,c.esito,c.riferimento+' '+c.ids])]})
 return doc
}
