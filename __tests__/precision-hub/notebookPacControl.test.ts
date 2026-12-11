import test from 'node:test'
import assert from 'node:assert/strict'
import {pacChecks,noEco,noSra,type PacDocument} from '../../services/notebookPacControl'
import type {ProductionCycle} from '../../services/productionCycleRegister'
const period={from:'2024-11-01',to:'2025-10-31'}
const cycle:ProductionCycle={id:'cycle',year:2025,parcel:'campo',area:1,fields:{name:'Orzo',crop:'Orzo',region:'Piemonte',start:'2024-12-01',end:'2025-09-01'},flags:['SRA19 / ACA19 – Azione 2','ECO 4']}
const doc:PacDocument={id:'one',title:'ACA19 Azione 2',reference:null,campaign:2025,valid_from:null,valid_until:null,supersedes:null,notebook_document_links:[{target_table:'farm_parcels',target_id:'campo'}]}
const op={date:'2024-12-01',kind:'Semina' as const,sourceId:'one',sourceTable:'logs',parcelId:'campo',title:'Semina'}
test('PAC collega azione, campo, date della campagna e prove correnti',()=>{
  const docs=[doc,{...doc,id:'wrong',title:'SRA19 Azione 1'},{...doc,id:'expired',valid_until:'2024-11-30'},
    {...doc,id:'other',notebook_document_links:[{target_table:'farm_parcels',target_id:'altro'}]},{...doc,id:'old',campaign:2024},
    {...doc,id:'replaced'},{...doc,id:'replacement',supersedes:'replaced',title:'ECO 5'}]
  const [check]=pacChecks([cycle],docs,[op,op,{...op,date:'2024-11-30',sourceId:'before'},{...op,parcelId:'altro',sourceId:'elsewhere'}],'campo',2025,period)
  assert.deepEqual(check.measures[0].files.map(d=>d.id),['one'])
  assert.deepEqual(check.measures[0].gaps,[])
  assert.equal(check.events.length,1)
  assert.ok(check.measures[1].gaps.some(g=>g.includes('precedente')))
})
test('Adesione assente, negativa esplicita, contraddittoria e annualità errata',()=>{
  const run=(flags:string[])=>pacChecks([{...cycle,flags}],[],[],'campo',2025,period)[0]
  assert.equal(run([]).missing.length,2)
  assert.deepEqual(run([noSra,noEco]).missing,[])
  assert.ok(run([noSra,...cycle.flags]).missing.some(g=>g.includes('contraddittoria')))
  assert.equal(pacChecks([cycle],[],[],'campo',2024,period).length,0)
})
test('Lacune specifiche e codici SRA aggiuntivi',()=>{
  const [c]=pacChecks([{...cycle,fields:{...cycle.fields,additionalSra:'SRA08'},flags:['SRA01 / ACA01','ECO 5']}],[],[],'campo',2025,period)
  assert.ok(c.measures[0].gaps.includes('Metodo di difesa mancante'))
  assert.ok(c.measures[1].gaps.includes('Periodo di fioritura da documentare'))
  assert.equal(c.measures[2].flag,'SRA08')
})
test('Gli interruttori PAC isolano anche dichiarazioni negative, contraddizioni e codici aggiuntivi',()=>{
  const mixed={...cycle,fields:{...cycle.fields,additionalSra:'SRA08 ?'},flags:[noSra,noEco,'ECO 5']}
  const check=(sra:boolean,eco:boolean)=>pacChecks([mixed],[],[],'campo',2025,period,{sra,eco})
  const [sra]=check(true,false)
  assert.deepEqual(sra.measures.map(m=>m.flag),['SRA08'])
  assert.deepEqual(sra.none,[noSra])
  assert.deepEqual(sra.missing,['Codice SRA aggiuntivo da verificare','Dichiarazione SRA contraddittoria'])
  const [eco]=check(false,true)
  assert.deepEqual(eco.measures.map(m=>m.flag),['ECO 5'])
  assert.deepEqual(eco.none,[noEco])
  assert.deepEqual(eco.missing,['Dichiarazione ecoschemi contraddittoria'])
  assert.deepEqual(check(false,false),[])
})
