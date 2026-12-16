import test from 'node:test'
import assert from 'node:assert/strict'
import { loadAuthorizedExportDataset, renderExportJson, renderExportCsv, renderExportPdf } from '@/services/regulatoryExportService.server'

const garden = { id: 'g', user_id: 'owner', name: 'Test' }
const row = { id: 'a', parcel_id: 'p', parcel_label: 'Campo', treatment_date: '2027-01-03', product_name: 'Prova',
  crop_name: 'Pomodoro', eppo_code: 'LYPES', registration_number: '123', dosage: 2, dosage_unit: 'kg_per_ha',
  area_treated: 5000, created_at: '2027-01-05T08:00:00Z', area_identification_method: 'catastale', surface_type: 'agricola' }
const sources: Record<string, object[]> = {
  farm_parcels: [{ id: 'p', farm_id: 'f' }], farm_profiles: [{ id: 'f', cuaa: '00743110157', legal_name: 'Azienda' }],
  treatment_register: [row,
    { id: 'c', parcel_id: 'p', treatment_date: '2027-01-03', product_name: 'Serra', crop_name: 'Pomodoro', dosage: 500, dosage_unit: 'ml',
      created_at: '2027-01-04T08:00:00Z', use_type: 'ambiente_chiuso', area_identification_method: 'altro', structure_ref: 'Serra 3',
      structure_volume_m3: 250, seed_quantity: 9, seed_quantity_unit: 'kg' },
    { id: 'd', parcel_id: 'p', treatment_date: '2027-01-03', product_name: 'Semi', crop_name: 'Grano', dosage: 200, dosage_unit: 'ml',
      created_at: '2027-01-04T08:00:00Z', use_type: 'sementi', area_identification_method: 'altro', seed_quantity: 100,
      seed_quantity_unit: 'kg', seed_lot_code: 'L1', structure_ref: 'residuo', surface_type:'agricola', area_treated:200 },
    { id: 'b', parcel_id: 'p', treatment_date: '2027-01-03', product_name: 'Vecchio', dosage: 1,
    dosage_unit: 'kg', created_at: '2027-03-01T08:00:00Z' }],
}
const client = { from(table: string) {
  return {
    select() { return this }, eq() { return this },
    in() { return table === 'farm_profiles' ? { data: sources[table] } : this },
    order() { return this }, range(start: number) { const d = sources[table] ?? []; return { data: d.slice(start, start + 1), count: d.length } },
  }
} } as unknown as Parameters<typeof loadAuthorizedExportDataset>[0]

test('export del registro: campi derivati dell\'allegato Reg. 2023/564', async () => {
  const out = await loadAuthorizedExportDataset(client, garden, 'phyto_register_eu', { from: '2027-01-01', to: '2027-12-31' })
  const byId = (id: string) => out.rows.find(r => r.sourceId === id)!
  const ok = byId('a'), late = byId('b')
  assert.equal(ok.hectares, 0.5)
  assert.equal(ok.quantityPerHa, 2)
  assert.equal(ok.quantityPerHaUnit, 'kg')
  assert.equal(ok.areaIdentificationMethod, 'catastale')
  assert.equal(ok.surfaceType, 'agricola')
  assert.equal(ok.registrationStatus, 'ok')
  assert.equal(ok.registrationDelayDays, 2)
  assert.equal(late.hectares, null)
  assert.equal(late.quantityPerHa, null)
  assert.equal(late.registrationStatus, 'late')
  assert.equal(late.registrationDeadline, '2027-02-02')
  assert.equal(late.registrationDelayDays, 57)
  for(const render of [renderExportJson, renderExportCsv, renderExportPdf]) {
    const file=new TextDecoder().decode(render(out))
    assert.match(file, /2027-02-02/)
    assert.match(file, /Registrato in ritardo/)
    assert.doesNotMatch(file, /due_soon|Da registrare entro/)
  }
  assert.match(String(late.warnings), /Metodo di identificazione area/)
  assert.match(String(late.warnings), /Quantità per ettaro/)
})

test('export: ambiente chiuso e sementi, senza campi del tipo sbagliato', async () => {
  const out = await loadAuthorizedExportDataset(client, garden, 'phyto_register_eu', { from: '2027-01-01', to: '2027-12-31' })
  const byId = (id: string) => out.rows.find(r => r.sourceId === id)!
  const serra = byId('c'), semi = byId('d'), legacy = byId('a')
  assert.equal(serra.useType, 'ambiente_chiuso')
  assert.equal(serra.quantityPerUnit, 0.002)
  assert.equal(serra.quantityPerUnitUnit, 'L/m3')
  assert.equal(serra.structureRef, 'Serra 3')
  assert.equal(serra.seedQuantity, null) // residuo di un tipo precedente: non esportato
  assert.equal(serra.hectares, null)
  assert.doesNotMatch(String(serra.warnings), /Numero deposito/)
  assert.equal(semi.useType, 'sementi')
  assert.equal(semi.quantityPerUnit, 0.002)
  assert.equal(semi.quantityPerUnitUnit, 'L/kg')
  assert.equal(semi.seedLotCode, 'L1')
  assert.equal(semi.structureRef, null)
  assert.equal(semi.surfaceType, null)
  assert.equal(semi.areaSqm, null)
  assert.doesNotMatch(String(serra.warnings), /Superficie/)
  assert.equal(legacy.useType, 'superfici')
  assert.equal(legacy.quantityPerUnit, null)
})


function readExport(text:string){
 assert.ok(text.startsWith('sep=,\r\n')&&text.includes('\r\n\r\n'))
 text=text.slice(text.indexOf('\r\n\r\n')+4)
 const rows:string[][]=[[]]
 const tokens=/"((?:""|[^"])*)"(,|\r?\n|$)/gy
 while(tokens.lastIndex<text.length){
   const match=tokens.exec(text)
   assert.ok(match,'Formato CSV di esportazione inatteso')
   rows.at(-1)!.push(match[1].replaceAll('""','"'))
   if(match[2].endsWith('\n')&&tokens.lastIndex<text.length)rows.push([])
 }
 return rows
}
import {buildEntries,type NotebookData} from '@/services/campaignNotebookService'
import {registerFields} from '@/services/notebookProfileChecks'
test('Registro UE 2026 · riconcilia campi di tre usi, rettifica e annullamento in PDF CSV JSON',async()=>{
 const snapshot:NotebookData={treatment_register:sources.treatment_register.map((r,i)=>({
   ...r,treatment_date:'2026-03-10',created_at:'2026-03-11T08:00:00Z',revision_no:i===0?2:1,registration_number:'123',
   ...(i===3?{voided_at:'2026-03-12T08:00:00Z',void_reason:'Doppione'}:{})
 }))}
 const options={v2:true,snapshot,from:'2026-01-01',to:'2026-12-31'}
 const active=await loadAuthorizedExportDataset(client,garden,'phyto_register_eu',options)
 const history=await loadAuthorizedExportDataset(client,garden,'phyto_register_eu',{...options,includeVoided:true})
 const checks=registerFields(buildEntries(snapshot,true),'Trattamenti')
 assert.equal(checks.length,3)
 for(const out of [active,history]){
   const audit=out===history
   const json=JSON.parse(new TextDecoder().decode(renderExportJson(out)))
   const csv=readExport(new TextDecoder().decode(renderExportCsv(out)))
   const start=csv.findIndex(r=>r.includes('sourceId'))
   assert.ok(start>=0)
   const records=csv.slice(start+1).map(r=>Object.fromEntries(csv[start].map((k,i)=>[k,r[i]])))
   const pdf=new TextDecoder('windows-1252').decode(renderExportPdf(out))
   assert.equal(json.rows.length,audit?4:3)
   assert.equal(records.length,json.rows.length)
   assert.equal(pdf.includes('ANNULLATO'),audit)
   assert.equal(pdf.includes('Vecchio'),audit)
   assert.equal(json.rows.find((r:{sourceId:string})=>r.sourceId==='b')?.voidReason,audit?'Doppione':undefined)
   assert.equal(records.find(r=>r.sourceId==='b')?.voidReason,audit?'Doppione':undefined)
   assert.equal(pdf.includes('Doppione'),audit)
   assert.match(pdf,/Rev\. 2/)
   for(const term of ['L\/kg','L\/m3','Serra 3','Lotto sementi L1'])assert.ok(pdf.includes(term),term)
   for(const check of checks){
     const key=check.id.split('/')[1]
     const matches=records.filter(r=>r.sourceId===key)
     assert.equal(matches.length,1)
     const exported=json.rows.find((r:{sourceId:string})=>r.sourceId===key)
     const value=check.special?'quantityPerUnit':'quantityPerHa'
     const unit=check.special?'quantityPerUnitUnit':'quantityPerHaUnit'
     assert.equal(exported.revision,check.revision)
     assert.equal(exported.useType,check.fields.uso)
     assert.equal(exported[value],check.fields.doseHa??check.fields.dose)
     assert.equal(exported[unit],check.fields.unita+(check.special?'/'+check.fields.base:''))
     for(const field of ['revision','useType',value,unit,'registrationNumber'])assert.equal(matches[0][field],String(exported[field]))
   }
 }
})
