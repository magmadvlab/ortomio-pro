import type { NutritionTreatment } from '@/types/nutrition'
import type { PhytoUnitOption } from './cultivationPlan'

export type PhytoDraft = {
  scope:string
  id:string
  revision:number
  updated?:number
  form:Partial<NutritionTreatment>
  units:PhytoUnitOption[]
  search:string
  outcome:'good'|'attention'|'critical'|null
  followUp:boolean
  // Only an explicit submit can set this immutable request.
  payload?:Omit<NutritionTreatment,'id'|'createdAt'|'updatedAt'>
}

function storageError(error:DOMException|null){
  if(error?.name==='QuotaExceededError') return new Error('Spazio sul dispositivo esaurito. Libera spazio senza cancellare i dati del browser.')
  return new Error('Archivio locale non disponibile. Controlla lo spazio libero e le impostazioni del browser.')
}

function transact<T>(write:boolean, run:(store:IDBObjectStore,done:(value:T)=>void,fail:(reason:string)=>void)=>void) {
  return new Promise<T>((resolve,reject)=>{
    const connection=indexedDB.open('ortomio-phyto',1)
    connection.onupgradeneeded=()=>{
      connection.result.createObjectStore('v1',{keyPath:['scope','id']}).createIndex('scope','scope')
    }
    connection.onerror=()=>reject(storageError(connection.error))
    connection.onsuccess=()=>{
      const db=connection.result
      let value:T
      try {
        const tx=db.transaction('v1',write?'readwrite':'readonly',{durability:'strict'})
        tx.oncomplete=()=>resolve(value)
        tx.onabort=()=>reject(storageError(tx.error))
        run(tx.objectStore('v1'),v=>{ value=v },reason=>{
          reject(new Error(reason))
          tx.abort()
        })
      } catch(error) {reject(error)}
      finally {db.close()}
    }
  })
}

export function readDrafts(scope:string) {
  return transact<PhytoDraft[]>(false,(store,done)=>{
    const req=store.index('scope').getAll(scope)
    req.onsuccess=()=>done(req.result)
  })
}

// Check and write in the same transaction. An old tab may never recreate or
// discard a submitted draft after another tab has acknowledged it.
function change(draft:PhytoDraft,remove:boolean) {
  return transact<PhytoDraft>(true,(store,done,fail)=>{
    const key=[draft.scope,draft.id]
    const req=store.get(key)
    req.onsuccess=()=>{
      if((req.result?.revision??0)!==draft.revision){
        fail('Bozza modificata in un’altra scheda. Verifica le due versioni prima di continuare.')
        return
      }
      const updated={...draft,revision:draft.revision+1,updated:Date.now()}
      if(remove) store.delete(key)
      else store.put(updated)
      done(updated)
    }
  })
}
export const writeDraft=(draft:PhytoDraft)=>change(draft,false)
export const removeDraft=(draft:PhytoDraft)=>change(draft,true)
