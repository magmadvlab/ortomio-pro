import test from 'node:test'
import assert from 'node:assert/strict'
import { NotImplementedSianGateway, SianUnavailableError, type SianGateway } from '../../services/sian/sianGateway'
import { MockSianGateway } from './fixtures/MockSianGateway'

const campaign = { cuaa:'00743110157', year:2027, entries:[] }

test('Il gateway applicativo blocca tutte le operazioni prima di qualsiasi chiamata di rete', async t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('Non contattare servizi esterni')})
  const gateway:SianGateway=new NotImplementedSianGateway()
  await assert.rejects(gateway.importParcels(campaign.cuaa),SianUnavailableError)
  await assert.rejects(gateway.submitNotebook(campaign),SianUnavailableError)
  await assert.rejects(gateway.getReceipt('id'),SianUnavailableError)
  assert.equal(fetch.mock.callCount(),0)
})

test('Le particelle simulate sono separate per CUAA e restano copie locali',async()=>{
  const gateway=new MockSianGateway(new Map([[campaign.cuaa,[{
    name:'Esempio',pcg_reference:'prova',cadastral_municipality:'Test',sheet:'02',parcel:'004',subparcel:'',
    area_ha:1.2,source:'import',field_row_id:null,zone_id:null,
  }]]]))
  const rows=await gateway.importParcels(campaign.cuaa)
  assert.equal(rows[0].parcel,'004')
  rows[0].parcel='cambiata'
  assert.equal((await gateway.importParcels(campaign.cuaa))[0].parcel,'004')
  assert.deepEqual(await gateway.importParcels('altro'),[])
})

test('La ricevuta di test è marcata come simulazione e isolata per istanza',async()=>{
  const gateway=new MockSianGateway()
  const {id}=await gateway.submitNotebook(campaign)
  assert.deepEqual(await gateway.getReceipt(id),{id,simulated:true,status:'accepted'})
  assert.equal(await new MockSianGateway().getReceipt(id),null)
  assert.notEqual((await gateway.submitNotebook(campaign)).id,id)
  const rejected=new MockSianGateway(new Map(),'rejected')
  const result=await rejected.submitNotebook(campaign)
  assert.equal((await rejected.getReceipt(result.id))?.status,'rejected')
})
