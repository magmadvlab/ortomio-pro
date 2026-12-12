import test from 'node:test'
import assert from 'node:assert/strict'
import {campaignPeriod,campaignYear,inCampaign} from '../../services/notebookCampaign'

for(const [start,first,last] of [
  ['01-01','2024-01-01','2024-12-31'],
  ['11-01','2023-11-01','2024-10-31'],
  ['11-11','2023-11-11','2024-11-10'],
  ['05-15','2023-05-15','2024-05-14'],
] as const){
  test('Campagna 2024 con inizio '+start,()=>{
    const range=campaignPeriod(2024,start)
    assert.deepEqual(range,{from:first,to:last})
    for(const day of [first,'2024-02-29',last]){
      assert.equal(campaignYear(day,start),2024)
      assert.ok(inCampaign(day,range))
    }
    for(const year of [2023,2025]){
      const other=campaignPeriod(year,start)
      assert.ok(!inCampaign(other.from,range)&&!inCampaign(other.to,range))
    }
  })
}
