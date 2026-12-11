import type { SupabaseClient } from '@supabase/supabase-js'
import { readFertilizerLedger } from './localFertilizationLedger'
import { productionCycleKey } from './productionCycleRegister'

const categories = ['materiali','sementi','piantine','fertilizzanti','monitoraggi'] as const
const groups:Record<string,string> = { materiali:'lots',sementi:'movements',piantine:'movements',fertilizzanti:'movements',monitoraggi:'records' }
export type BrowserArchive = { key:string; kind:string; raw:string; positions:number[] }
export type RecoveryResult = { snapshot:string; kind:string; position:number; outcome:string; source:string|null }

export function browserArchives(storage:Storage, user:string, garden:string) {
  const prefix=productionCycleKey(user,garden)
  const exact=new Map([[prefix,'cycles'],[prefix+':delivery-sites','sites'],[prefix+':cadastre','cadastre'],[prefix+':cadastral-rotations','rotations']])
  for (const kind of categories) exact.set('ortomio:qdc:'+kind+':v1:'+JSON.stringify([user,garden]),kind)
  const order=['cycles','sites','cadastre','rotations','fertilization-areas','irrigation-areas',...categories]
  const found:BrowserArchive[]=[]
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i)
    if(!key) continue
    const kind=exact.get(key)??(key.startsWith(prefix)?/^:(fertilization-areas|irrigation-areas):[0-9]{4}$/.exec(key.slice(prefix.length))?.[1]:undefined)
    if(!kind) continue
    const raw=storage.getItem(key)
    if(raw===null) continue
    let positions:number[]=[-1]
    try{
      const data=JSON.parse(raw)
      const rows=groups[kind]?data[groups[kind]]:data
      if(kind==='fertilizzanti')readFertilizerLedger(raw,garden)
      if(Array.isArray(rows)&&(!groups[kind]||data.version===1)) positions=rows.map((_,position)=>position)
    }catch{ /* The original bytes go to quarantine with the snapshot. */ }
    found.push({key,kind,raw,positions})
  }
  return found.sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind)||a.key.localeCompare(b.key))
}

export async function inspectBrowserArchives(db:SupabaseClient, user:string, garden:string, storage:Storage, onlyKind?:string, materialCategory?:string) {
  const result:RecoveryResult[]=[]
  for(const archive of browserArchives(storage,user,garden)){
    if(onlyKind&&archive.kind!==onlyKind)continue
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(archive.raw))
    const checksum=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
    const {data:snapshot,error}=await db.rpc('capture_notebook_legacy',{
      p_garden:garden,p_key:archive.key,p_original:archive.raw,p_checksum:checksum,
    })
    if(error||typeof snapshot!=='string') throw Error('Copia del registro '+archive.kind+' non confermata.')
    const lots=materialCategory&&archive.kind==='materiali'&&archive.positions.some(p=>p>=0)?JSON.parse(archive.raw).lots:undefined
    for(const position of archive.positions){
      if(lots&&position>=0&&lots[position]?.category!==materialCategory)continue
      result.push(await reconcileBrowserItem(db,{snapshot,kind:archive.kind,position},false))
    }
  }
  if(!onlyKind){
    const {data,error}=await db.rpc('capture_notebook_cadastre_archive',{p_garden:garden})
    if(error)throw Error('Verifica del catasto preesistente non riuscita.')
    if(data)for(let position=0;position<data.count;position++){
      result.push(await reconcileBrowserItem(db,{snapshot:data.snapshot,kind:'Catasto preesistente',position},false))
    }
  }
  return result
}

export async function reconcileBrowserItem(db:SupabaseClient, row:Pick<RecoveryResult,'snapshot'|'kind'|'position'>, apply:boolean):Promise<RecoveryResult> {
  const {data,error}=await db.rpc('reconcile_notebook_item',{p_snapshot:row.snapshot,p_position:row.position,p_apply:apply})
  if(error||!data?.outcome) throw Error('Connessione al registro interrotta. Ripeti la verifica dalla stessa postazione.')
  return {...row,outcome:data.outcome,source:data.source}
}

export async function recoverStock(db:SupabaseClient,user:string,garden:string,kind:string,materialCategory?:string){
  const rows=await inspectBrowserArchives(db,user,garden,localStorage,kind,materialCategory)
  for(const row of rows){
    const result=await reconcileBrowserItem(db,row,true)
    if(result.outcome!=='verified')throw Error('Trasferimento sospeso. Verifica conflitti e quarantena in Controlli.')
  }
}

export async function requireStockActivation(db:SupabaseClient,garden:string,kind:string){
  const {data,error}=await db.from('notebook_stock_activation').select('kind').eq('garden_id',garden).eq('kind',kind).maybeSingle()
  if(error)throw Error('Verifica dello stato del magazzino non riuscita.')
  if(!data)throw Error('Apri Controlli → Recupera i registri di questo browser per riconciliare e attivare il magazzino.')
}
