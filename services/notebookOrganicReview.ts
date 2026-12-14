import fertilizers from '../data/notebookFertilizerDecrees.json'
import sulphur from '../data/notebookSulphur.json'
import {catalogNumber,canCopyProduct,type OfficialProduct} from './ministryCatalog'
import type {NotebookEntry} from './campaignNotebookService'
import type {TechnicalFile} from './notebookTechnicalReview'

const same=(a:unknown,b:string)=>String(a??'').trim().toUpperCase()===b.trim().toUpperCase()
export function organicTreatment(e:NotebookEntry,rule:TechnicalFile['fitosanitari'][number]|undefined,label:boolean,current?:OfficialProduct){
 const d=e.details
 const id=catalogNumber(String(d.registration_number??''))
 if(current&&current.source_date===e.date){
   if(current.registration_number!==id||!same(d.product_name,current.name))return 'BIO non verificabile · identità ministeriale discordante'
   if(!canCopyProduct(current,e.date))return 'BIO · stato ministeriale '+current.status+' o periodo non verificato'
   const active=current.active_ingredient!
   const sulfur=same(active,'SULPHUR (ZOLFO)')
   if(!same(d.active_ingredient,active)&&!(sulfur&&['ZOLFO','SULPHUR'].some(s=>same(d.active_ingredient,s))))
     return 'BIO non verificabile · composizione discordante'
   if(!e.date.startsWith('2026-'))return 'BIO · verificare allegato I della campagna e condizioni del formulato'
   if(!sulfur&&!same(active,'COPPER OXYCHLORIDE'))return 'BIO · identità e stato ministeriale riscontrati, sostanze e restrizioni da verificare in allegato I'
   if(!rule?.bio||!rule.ammesso||!label||catalogNumber(rule.numero)!==id||!same(e.crop,rule.coltura)||!same(d.target_pest,rule.avversita)||e.date<rule.dal||e.date>rule.al)
     return 'BIO · sostanza in allegato I, uso o etichetta da riscontrare'
   return sulfur?'BIO · zolfo 292A e registro ministeriale del '+e.date+'. Verificare condizioni di etichetta e necessità.':
     'BIO · ossicloruro di rame 10E, verificare limite di 28 kg/ha di rame in sette anni e condizioni di etichetta'
 }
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

// Snapshot dates cannot establish continued authorisation after the published amendment.
const published:Record<string,string>={'0081633':'2026-02-19','0253118':'2026-05-27','0455681':'2026-09-10'}
const products:Record<string,(string|boolean)[]>=fertilizers
export function organicFertilizer(name:string,date:string,rule:TechnicalFile['concimi'][number]|undefined){
 const id=rule?.registroMasaf
 const match=id&&Object.hasOwn(products,id)?products[id]:null
 if(!rule||!match||rule.fabbricanteMasaf!==match[0]||!same(name,String(match[1])))
   return 'BIO non verificabile · registro, fabbricante o nome assenti o discordanti'
 const decree=String(match[2])
 const snapshot=published[decree]
 if(date!==snapshot||date<rule.dal||date>rule.al)return 'BIO non verificabile · serve registro alla data di impiego. Voce MASAF '+decree+' del '+snapshot
 if(match[3]==='N')return 'BIO non ammesso nella voce MASAF '+decree
 if(rule.bio===false)return 'BIO · discordanze tra fonte tecnica e voce S MASAF '+decree
 if(!match[4])return 'BIO · voce S MASAF '+decree+', verificare categoria e condizioni specifiche dell’allegato II'
 if(rule.borlandaAmmoniacale===true)return 'BIO · borlanda ammoniacale esclusa dall’allegato II'
 if(rule.borlandaAmmoniacale!==false||rule.bio!==true)return 'BIO · voce S, verificare borlanda non ammoniacale e fonte tecnica'
 return 'BIO · riscontro positivo della voce S MASAF '+decree+' e allegato II, subordinato alla composizione dichiarata non ammoniacale'
}
