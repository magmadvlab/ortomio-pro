import test from 'node:test'
import assert from 'node:assert/strict'
import {seasonFacts,seasonSummary,evidenceText,netWater} from '../../services/seasonMemory'
import {campaignPeriod,campaignYear,campaignCalendars,type CampaignStart} from '../../services/notebookCampaign'
import {plantBalance} from '../../services/plantBalance'
import {harvestWarnings,buildEntries} from '../../services/campaignNotebookService'
const period=campaignPeriod(2027,'11-01')
const filter={period,today:'2027-06-01'}
const day='2026-12-30'
const water={id:'w',date:day,completed:true,liters_applied:16,field_row_id:'A'}
test('Quattro calendari, un solo periodo per il giorno di passaggio',()=>{
  for(const start of Object.keys(campaignCalendars) as CampaignStart[]){
    const p=campaignPeriod(2027,start)
    assert.equal(campaignYear(p.from,start),2027)
    assert.equal(campaignYear(p.to,start),2027)
    assert.equal(campaignYear(campaignPeriod(2026,start).to,start),2026)
  }
})
test('Madri uniche, raccolta in altra annata civile, filari, bozze e futuro esclusi',()=>{
  const facts=seasonFacts({watering_logs:[water,water,{...water,id:'b',field_row_id:'B'},
    {...water,id:'p',completed:false},{...water,id:'future',date:'2027-07-01'}],
    harvest_logs:[{id:'h',field_row_id:'A',harvest_date:'2027-01-02',quantity:2000,unit:'g'}]})
  const a=seasonSummary(facts,{...filter,row:'A'})
  assert.equal(a.liters,16)
  assert.equal(a.litersPerKg,8)
  assert.equal(seasonSummary(facts,filter).liters,32)
  assert.equal(seasonSummary(facts,{...filter,phase:'61'}).liters,null)
  assert.equal(plantBalance([{id:'p',operationType:'watering',quantity:0.8,unit:'L',operationDate:day},
    {id:'w',operationType:'watering',operationDate:day,quantity:16,unit:'L',isFieldRowOperation:true}],period.from,period.to).groups[0].amount,0.8)
})
test('Cicli sovrapposti, parcelle condivise e m³',()=>{
  const cycle={id:'a',year:2027,parcel:'p',area:1,flags:[],fields:{start:day,end:'2027-02-01',crop:'Melo'}}
  const record={id:'x',operation:'Irrigazioni',occurred_on:day,parcel_ids:['p'],details:{waterTotal:2}}
  const facts=seasonFacts({notebook_operation_records:[record,{...record,id:'y',parcel_ids:['p','q']}]})
  const a=seasonSummary(facts,{...filter,cycle,cycles:[cycle]})
  assert.equal(a.liters,2000)
  assert.equal(a.ambiguous,1)
  assert.equal(seasonSummary(facts,{...filter,cycle,cycles:[cycle,{...cycle,id:'b'}]}).liters,null)
})
test('Apporti distinti e titolo ignoto, nessun saldo inventato',()=>{
  const log={application_date:day,dosage:10,dosage_unit:'kg',nitrogen_n:8}
  const facts=seasonFacts({fertilizer_application_logs:[{...log,id:'a'},{...log,id:'b'}]})
  const a=seasonSummary(facts,filter)
  assert.equal(a.N,1.6)
  assert.equal(a.K,null)
  assert.match(evidenceText(a).join(' '),/analisi/)
})
test('Pioggia efficace, riserva precedente e dato impossibile',()=>{
  const w={kc:1,et:5,rain:2,rainPct:50,reserve:1}
  assert.equal(netWater(w),3)
  assert.equal(netWater({...w,reserve:8}),0)
  assert.ok(Number.isNaN(netWater({...w,rainPct:101})))
})
test('Intervallo oltre campagna, al limite, altra fila, annullamento',()=>{
  const t={id:'t',treatment_date:day,pre_harvest_interval_days:5,field_row_id:'A'}
  const h={id:'h',harvest_date:'2027-01-01',field_row_id:'A'}
  const rows=buildEntries({treatment_register:[t,{...t,id:'v',voided_at:day}],harvest_logs:[h,
    {...h,id:'b',field_row_id:'B'},{...h,id:'c',harvest_date:'2027-01-04'}]},true)
  assert.deepEqual(harvestWarnings(rows,2027).map(w=>w.harvest.sourceId),['h'])
})

import {availableBalance} from '../../services/seasonMemory'
test('La disponibilità richiede un coefficiente esplicito, non riporta il totale lordo',()=>{
  const b={initial:3,supplied:10,removed:2,losses:1,fraction:50,demand:8}
  assert.deepEqual(availableBalance(b),{balance:5,gap:3})
  assert.equal(availableBalance({...b,supplied:null}),null)
  assert.equal(availableBalance({...b,fraction:101}),null)
  assert.equal(availableBalance({...b,removed:NaN}),null)
})
test('Raccolta multiparcella del Quaderno, controllo limitato alla particella coincidente',()=>{
  const t={id:'a',treatment_date:day,production_unit_ids:['A'],pre_harvest_interval_days:6}
  const facts=seasonFacts({treatment_register:[t],notebook_operation_records:[{
    id:'h',operation:'Raccolte',occurred_on:'2027-01-02',parcel_ids:['A','B'],details:{quantity:2,unit:'kg'}
  }]})
  const entries=facts.map(f=>f.entry)
  assert.equal(harvestWarnings(entries,2027,'A').length,1)
  assert.equal(harvestWarnings(entries,2027,'B').length,0)
})
