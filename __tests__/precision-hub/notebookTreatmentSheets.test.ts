import test from 'node:test'
import assert from 'node:assert/strict'
import type {NotebookEntry} from '../../services/campaignNotebookService'
import {recordedTreatmentSheets} from '../../services/notebookTreatmentSheets'

const entry:NotebookEntry={kind:'Trattamento',sourceTable:'treatment_register',sourceId:'a',parcel:'Campo',parcelId:'p',date:'2025-03-01',
  title:'Prodotto',crop:'Orzo',warnings:[],details:{product_name:'Prodotto',dosage:2,dosage_unit:'g_per_liter',mixture_liters:125,water_volume_hl_per_ha:0,total_water_hl:0.9}}
test('Le quantità dipendono dalla miscela registrata e conservano gli zeri',()=>{
  const prep=Object.fromEntries(recordedTreatmentSheets(entry).sections[1].rows)
  assert.equal(prep['Dose'],'2 g/L')
  assert.equal(prep['Quantità di prodotto calcolata'],'0,25 kg')
  assert.equal(prep['Acqua per ettaro'],'0 hL/ha')
  assert.equal(prep['Acqua totale'],'0,9 hL')
  assert.equal(prep['Miscela totale'],'125 L')
})
test('Il volume di acqua non sostituisce una miscela ignota',()=>{
  const prep=Object.fromEntries(recordedTreatmentSheets({...entry,details:{...entry.details,mixture_liters:null,water_volume_hl_per_ha:null}}).sections[1].rows)
  assert.equal(prep['Quantità di prodotto calcolata'],'Non determinabile')
  assert.equal(prep['Miscela totale'],'Non registrato')
  assert.equal(prep['Acqua per ettaro'],'Non registrato')
})
