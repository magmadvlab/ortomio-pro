import test from 'node:test'
import assert from 'node:assert/strict'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildEntries, loadNotebookData, readNotebookForDisplay, recentOperations } from '../../services/campaignNotebookService'

const useFields=['use_type','structure_ref','structure_volume_m3','structure_surface_m2','seed_quantity','seed_quantity_unit','seed_lot_code']
const annex=['area_identification_method','surface_type']
type ErrorResponse={code:string;message:string}
function setup(missing:string[],rpcError:ErrorResponse|null={code:'PGRST202',message:'function missing'}, tableError?:ErrorResponse) {
  const calls:string[][]=[]
  const row={id:'rec',treatment_date:'2026-03-01',product_name:'Campione',revision_no:2,voided_at:null}
  const db={
    rpc:async()=>({data:rpcError?null:{treatment_register:[row]},error:rpcError}),
    from(table:string){let cols:string[]=[];let garden=''
      const finish=()=>{
        assert.equal(garden,'orto')
        if(table!=='treatment_register')return {data:[],error:null,count:0}
        calls.push(cols)
        const col=cols.find(k=>missing.includes(k))
        const error=tableError??(col?{code:'42703',message:'column treatment_register.'+col+' does not exist'}:null)
        return {data:error?null:[row],error,count:error?null:1}
      }
      const q={
        select(s:string){cols=s.split(',');return q},eq(k:string,v:string){if(k==='garden_id')garden=v;return q},
        in(){return q},is(){return q},not(){return q},order(){return q},range:finish,limit:finish,
      }
      return q
    },
  } as unknown as SupabaseClient
  return {db,calls}
}
test('la vista del Quaderno legge le registrazioni sullo schema precedente della preview',async()=>{
  const {db,calls}=setup([...annex,...useFields])
  const result=await readNotebookForDisplay(db,'orto')
  assert.equal(result.mode,'basic')
  assert.equal(buildEntries(result.rows)[0].title,'Campione')
  assert.ok(calls.every(cols=>cols.includes('voided_at')&&cols.includes('revision_no')))
  assert.ok(calls.length<=3)
})
test('su schema intermedio mantiene i campi di identificazione già presenti',async()=>{
  const {db,calls}=setup(useFields)
  assert.equal((await readNotebookForDisplay(db,'orto')).mode,'basic')
  assert.ok(annex.every(field=>calls.at(-1)?.includes(field)))
})
test('distingue schema completo, RPC assente e guasto o accesso negato',async()=>{
  const full=setup([],null)
  assert.equal((await readNotebookForDisplay(full.db,'orto')).mode,'extended')
  assert.equal(full.calls.length,0)
  assert.equal((await readNotebookForDisplay(setup([]).db,'orto')).mode,'standard')
  for(const code of ['42501','PGRST301','']){
    const denied=setup([],{code,message:'unavailable'})
    await assert.rejects(readNotebookForDisplay(denied.db,'orto'))
    assert.equal(denied.calls.length,0)
  }
  for(const col of ['voided_at','revision_no','treatment_date']){
    await assert.rejects(readNotebookForDisplay(setup([col]).db,'orto'))
  }
})
test('i permessi di tabella restano vincolanti e gli export non riducono le colonne',async()=>{
  const {db,calls}=setup([],undefined,{code:'42501',message:'denied'})
  await assert.rejects(readNotebookForDisplay(db,'orto'))
  assert.equal(calls.length,1)
  await assert.rejects(loadNotebookData(setup(useFields).db,'orto'))
})
test('Oggi può leggere le ultime attività anche senza le colonne successive',async()=>{
  const {db}=setup([...annex,...useFields])
  assert.equal((await recentOperations(db,'orto'))[0]?.title,'Campione')
})
test('il catasto conserva i campi disponibili anche quando manca la vista snapshot', async () => {
  for (const absent of [[], ['census_section'], ['census_section','belfiore_code']]) {
    const {db}=setup([])
    const from = db.from.bind(db)
    Object.assign(db,{from(table:string){
      if(table!=='farm_parcels')return from(table)
      let columns:string[]=[]
      const q={
        select(s:string){columns=s.split(',');return q},eq(){return q},order(){return q},
        range(){
          const field=columns.find(k=>absent.includes(k))
          if(field)return {data:null,count:null,error:{code:'42703',message:'column farm_parcels.'+field+' does not exist'}}
          return {data:[Object.fromEntries(columns.map(k=>[k,k]))],error:null,count:1}
        },
      }
      return q
    }})
    const [parcel]=(await readNotebookForDisplay(db,'orto')).rows.farm_parcels!
    assert.equal(parcel.sheet,'sheet')
    for(const k of ['belfiore_code','census_section'])assert.equal(k in parcel,!absent.includes(k))
  }
})

test('lo schema precedente alle unità multiple conserva le registrazioni anche per export', async () => {
  const {db, calls} = setup(['production_unit_ids', 'production_unit_labels'])
  assert.equal((await loadNotebookData(db, 'orto')).treatment_register?.[0]?.id, 'rec')
  assert.ok(calls.at(-1)?.includes('parcel_id'))
  assert.ok(calls.at(-1)?.includes('revision_no'))
})

test('una colonna acqua assente nello schema storico non nasconde le misure disponibili', async () => {
  const { db, calls } = setup(['water_application_mode','total_water_hl'])
  assert.equal((await loadNotebookData(db, 'orto')).treatment_register?.[0]?.id, 'rec')
  const last = calls.at(-1)!
  for (const field of ['mixture_liters','water_volume_hl_per_ha','treatment_date','parcel_id']) assert.ok(last.includes(field))
  assert.ok(!last.includes('total_water_hl'))
  assert.ok(!last.includes('water_application_mode'))
})
