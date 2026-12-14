import sulphur from '../data/notebookSulphur.json'
import {catalogNumber} from './ministryCatalog'
import type {NotebookEntry} from './campaignNotebookService'
import type {TechnicalFile} from './notebookTechnicalReview'

const same=(a:unknown,b:string)=>String(a??'').trim().toUpperCase()===b.trim().toUpperCase()
export function organicTreatment(e:NotebookEntry,rule:TechnicalFile['fitosanitari'][number]|undefined,label:boolean){
 const d=e.details
 const id=catalogNumber(String(d.registration_number??''))
 if(!Object.hasOwn(sulphur,id))return 'BIO non verificabile · formulato fuori estratto ministeriale'
 const product=sulphur[id as keyof typeof sulphur]
 if(!same(d.product_name,product.name)||!['SULPHUR (ZOLFO)','ZOLFO','SULPHUR'].some(s=>same(d.active_ingredient,s)))
   return 'BIO non verificabile · denominazione o composizione discordante'
 if(e.date!=='2026-12-14')return 'BIO non verificabile · serve estratto alla data di impiego'
 if(!product.start||product.start>e.date||!product.end||product.end<e.date||product.revoked||
    !/^(Autorizzato|Ri-registrato|Rinnovato)( |$)/.test(product.status))
   return 'BIO · stato ministeriale '+product.status+' o periodo non verificato'
 if(!rule||catalogNumber(rule.numero)!==id||e.date<rule.dal||e.date>rule.al||!same(e.crop,rule.coltura)||!same(d.target_pest,rule.avversita)||!rule.ammesso||rule.bio!==true||!label)
   return 'BIO · zolfo presente in allegato I, uso o etichetta da riscontrare'
 return 'BIO · riscontro positivo su identità, stato ministeriale al 14/12/2026 e zolfo in allegato I (292A). Verificare condizioni di etichetta e necessità.'
}

// DDG 0253118 and 0455681, extract of national register. The amendment is evidence only on its snapshot date.
const products=[
 ['0047925/26','00398/07','FULCIT-AA',true,'2026-09-10','0455681'],
 ['0048118/26','02750/20','HUMIC',true,'2026-09-10','0455681'],
 ['0047080/26','00005/06','ACTIVA SOIL',true],
 ['0047225/26','00383/07','Vegetalis',true],
 ['0047486/26','02352/19','OVERCROP',true],
 ['0047081/26','00012/06','NPK 13 13 20 BTC',false]
] as const
export function organicFertilizer(name:string,date:string,rule:TechnicalFile['concimi'][number]|undefined){
 const match=products.find(([id,manufacturer,product])=>id===rule?.registroMasaf&&manufacturer===rule.fabbricanteMasaf&&same(name,product))
 if(!match||!rule)return 'BIO non verificabile · registro, fabbricante o nome assenti o discordanti'
 const [,,,,snapshot='2026-05-27',decree='0253118']=match
 if(date!==snapshot||date<rule.dal||date>rule.al)return 'BIO non verificabile · serve registro alla data di impiego'
 if(!match[3])return 'BIO non ammesso nella voce MASAF '+decree
 if(rule.borlandaAmmoniacale===true)return 'BIO · borlanda ammoniacale esclusa dall’allegato II'
 if(rule.borlandaAmmoniacale!==false||rule.bio!==true)return 'BIO · voce S, verificare borlanda non ammoniacale e fonte tecnica'
 return 'BIO · riscontro positivo della voce S MASAF '+decree+' e allegato II, subordinato alla composizione dichiarata non ammoniacale'
}
