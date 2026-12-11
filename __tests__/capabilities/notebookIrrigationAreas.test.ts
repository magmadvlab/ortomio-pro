import test from 'node:test'
import assert from 'node:assert/strict'
import { asIrrigationArea,saveIrrigationArea } from '../../services/notebookIrrigationAreas'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ProductionCycle } from '../../services/productionCycleRegister'

const area=asIrrigationArea({id:'area',effective_on:'2026-03-01',recorded_at:'2026-03-02T00:00:00Z',
  schedule_id:'plan',schedule_name:'Zona nord',name:'Nord',irrigation_method:'A goccia',maximum_water:40,water_period:'campagna',
  units:[{id:'one',parcel:'p',year:2026,name:'Campo A',crop:'pomodoro'}]})
test('scrittura e consultazione conservano data, programma e sole unità selezionate',async()=>{
  const calls:unknown[]=[]
  const db={rpc:async(...args:unknown[])=>{calls.push(args);return {data:'area',error:null}}} as unknown as Pick<SupabaseClient,'rpc'>
  const one:ProductionCycle={id:'one',parcel:'p',year:2026,area:1,fields:{},flags:[]}
  await saveIrrigationArea(db,'orto',2026,area,[one,{...one,id:'other'}])
  assert.deepEqual(calls,[['save_notebook_irrigation_area',{p_garden:'orto',p_revision:0,p_campaign:2026,p_area:area,p_cycles:[one]}]])
  assert.equal(area.recordedAt,'2026-03-02T00:00:00Z')
  assert.equal(area.effectiveOn,'2026-03-01')
})
