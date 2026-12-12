import test from 'node:test'
import assert from 'node:assert/strict'
import { graphicSquareMeters, graphicAreaCheck } from '../../services/notebookGraphicArea'

test('misura in m² un contorno concavo anche se chiuso o invertito',()=>{
  const points=[{x:0,y:0},{x:200,y:0},{x:200,y:100},{x:100,y:100},{x:100,y:200},{x:0,y:200}]
  assert.equal(graphicSquareMeters(points),3)
  assert.equal(graphicSquareMeters([...points,points[0]].reverse()),3)
  assert.deepEqual(graphicAreaCheck(0.0003,3,0),{percent:Math.abs(3-0.0003*10000)/(0.0003*10000)*100,exceeds:false})
})

test('dato mancante, contorno degenere e poligono intrecciato sono non verificabili',()=>{
  for(const points of [null,[],[{x:'1',y:0}], [{x:0,y:0},{x:0,y:1},{x:0,y:2}],
    [{x:0,y:0},{x:400,y:200},{x:0,y:300},{x:200,y:0}]]) assert.equal(graphicSquareMeters(points),null)
  assert.equal(graphicAreaCheck(0,100,10),null)
  assert.equal(graphicAreaCheck(1,null,10),null)
})

test('confronta il valore assoluto prima di arrotondare, includendo il limite nei due versi',()=>{
  for(const sign of [-1,1]) {
    for(const [delta,exceeds] of [[999,false],[1000,false],[1000.00001,true]] as const) {
      assert.equal(graphicAreaCheck(1,10000+sign*delta,10)?.exceeds,exceeds)
    }
  }
})
