import test from 'node:test'
import assert from 'node:assert/strict'
import { measureZones, quantity, polygonArea } from '../../lib/prescription/zoneMetrics'
const rad=Math.PI/180
const width=10000/(6371008.8**2*rad*(Math.sin(40.001*rad)-Math.sin(40*rad)))
const box=(x:number,w:number)=>[[x,40],[x+w,40],[x+w,40.001],[x,40.001],[x,40]]
const zone=(x:number,w:number,rate:number)=>({
  geometry:{type:'Polygon' as const,coordinates:[box(x,w)]},
  prescription:{applicationRate:rate,unit:'kg/ha',applicationMethod:'broadcast' as const}
})
test('zone adiacenti da 1 e 2 ha, quantità ponderata',()=>{
  const rows=measureZones([zone(15,width,50),zone(15+width,2*width,80)])
  assert.equal(Math.round(rows[0].areaSqm),10000)
  assert.equal(Math.round(rows[1].areaSqm),20000)
  assert.equal(Math.round(quantity(rows)!.value),210)
  assert.equal(quantity(rows)!.unit,'kg')
})
test('rifiuta sovrapposizioni, anelli aperti e incrociati',()=>{
  assert.throws(()=>measureZones([zone(15,width,50),zone(15+width/2,width,80)]),/sovrapposte/)
  assert.throws(()=>polygonArea([box(15,width).slice(1)]))
  assert.throws(()=>polygonArea([[[0,0],[1,1],[0,1],[1,0],[0,0]]]))
})
