import test from 'node:test'
import { recentOperations } from '../../services/campaignNotebookService'
import assert from 'node:assert/strict'
import { entryKey, landQuery, operationMenu, notebookHref, notebookReturn, readNotebook } from '../../services/workspaceNavigation'
import { fieldRowScope } from '../../services/fieldRowScope'

test('notebook links retain campaign, parcel and unique event across reloads and returns',()=>{
  const entry={sourceTable:'planting_batches',sourceId:'one',kind:'Semina'}
  const detail=entryKey(entry)
  assert.notEqual(detail,entryKey({...entry,kind:'Trapianto'}))
  const state={garden:'orto A',year:2025,parcel:'1&2',tab:'Semine' as const,detail}
  const link=notebookHref(state)
  assert.deepEqual(readNotebook(new URL(link,'https://local').searchParams,2026),state)
  assert.equal(notebookReturn(link),link)
  for(const unsafe of ['//example.org','https://example.org','/app/quaderno/../other','javascript:alert(1)'])
    assert.equal(notebookReturn(unsafe),null)
  assert.deepEqual(readNotebook(new URLSearchParams('year=0&tab=attacco'),2026),
    {garden:'',year:2026,parcel:'',tab:'Riepilogo',detail:''})
})

test('row links retain the land zone and row, with no synthetic zone for unfiltered rows',()=>{
  assert.equal(landQuery('a',null),'garden=a')
  assert.equal(landQuery('a','zona 1',{fieldRow:'f&2'}),'garden=a&zone=zona+1&fieldRow=f%262')
})

test('land zones use the linked garden zone, and never broaden a failed filter',async t=>{
  const zones=[
    {id:'z',garden_id:'g',garden_zone_id:'rows',zone_name:'Nord'},
    {id:'foreign',garden_id:'other',garden_zone_id:'rows'},
    {id:'missing',garden_id:'g',garden_zone_id:null},
  ]
  t.mock.method(globalThis,'fetch',async()=>Response.json({zones}))
  const storage={getGardenZone:async(id:string)=>({id,gardenId:'g'})}
  assert.deepEqual(await fieldRowScope('g',null,storage),{id:undefined,name:''})
  assert.deepEqual(await fieldRowScope('g','z',storage),{id:'rows',name:'Nord'})
  for(const zone of ['missing','foreign','unknown']) await assert.rejects(fieldRowScope('g',zone,storage))
  await assert.rejects(fieldRowScope('g','z',{getGardenZone:async()=>({id:'rows',gardenId:'other'})}))
})

test('today bounds each read to the chosen garden and separates sowing from transplant',async()=>{
  const tables:Record<string,object[]>={
    planting_batches:[{id:'one',sowing_date:'2026-03-01',transplanting_date:'2026-04-04'}],
    watering_logs:[{id:'two',date:'2026-03-10',completed:true,liters_applied:40}],
    harvest_logs:[{id:'old',harvest_date:'2025-08-03'}],
  }
  const client={from(table:string){
    const filters=new Map<string,unknown>()
    return {
      select(){return this},not(){return this},is(){return this},order(){return this},in(){return this},
      eq(key:string,value:unknown){filters.set(key,value);return this},
      limit(size:number){
        assert.equal(size,3)
        assert.equal(filters.get('garden_id'),'active')
        return {data:tables[table]??[],error:null}
      },
    }
  }}
  const entries=await recentOperations(client as unknown as Parameters<typeof recentOperations>[0],'active')
  assert.deepEqual(entries.map(row=>row.kind),['Trapianto','Irrigazione','Semina'])
})

test('le 17 sottovoci del Quaderno conservano una destinazione distinta al ricaricamento', () => {
  assert.equal(operationMenu.length, 17)
  assert.equal(new Set(operationMenu.map(item => item.tab)).size, 17)
  for (const { tab } of operationMenu) {
    const location = { garden: 'orto', year: 2026, parcel: 'parcella', tab, detail: '' }
    const url = new URL(notebookHref(location), 'http://localhost')
    assert.deepEqual(readNotebook(url.searchParams, 2025), location)
  }
})
