import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeCuaa, isValidCuaa } from '../../utils/cuaa'
import { parseParcelCsv, saveFarmProfile, saveFarmParcel } from '../../services/farmRegistryService'

test('CUAA, formato e checksum anche in omocodia', () => {
  assert.equal(normalizeCuaa(' rssmra85t10a562s '), 'RSSMRA85T10A562S')
  for (const value of ['RSSMRA85T10A562S', '00743110157', 'RSSMRA85T10A56NH']) assert.equal(isValidCuaa(value), true, value)
  for (const value of ['RSSMRA85T10A562A', '00743110158', '00000000000', 'ABC', '']) assert.equal(isValidCuaa(value), false, value)
})

test('CSV con BOM, virgola decimale, zeri iniziali e righe duplicate o errate', () => {
  const csv = '\ufefffoglio;particella;superficie;nome\r\n003;02;1,025;"Nord; 1"\r\n003;02;2;Sud\r\n4;03;-2;Altro'
  const { rows, errors } = parseParcelCsv(csv, 'Parma')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].sheet, '003')
  assert.equal(rows[0].area_ha, 1.025)
  assert.equal(rows[0].name, 'Nord; 1')
  assert.deepEqual(errors.map(e => e.line), [3, 4])
})

test('CSV senza comune, colonne errate, righe spezzate e file vuoto non sono importabili', () => {
  for (const csv of ['', 'foglio,particella,superficie\n1,2,3', 'nome,area\nA,B', 'foglio,particella,superficie,comune\n1,2,3,"A']) {
    assert.ok(parseParcelCsv(csv, '').errors.length)
  }
})

test('validazione prima della persistenza', async () => {
  const store = { upsertFarmProfile: async (p: any) => p, upsertFarmParcel: async (p: any) => p }
  const input = { legal_name: ' Azienda ', cuaa: ' 00743110157 ', vat_number: '', address: '', municipality: '', province: '', istat_code: '' }
  assert.equal((await saveFarmProfile(store, input)).legal_name, 'Azienda')
  await assert.rejects(saveFarmProfile(store, { ...input, cuaa: 'x' }), /CUAA/)
  const parcel = { ...parseParcelCsv('foglio,particella,superficie\n1,2,3', 'Roma').rows[0], garden_id: 'g', farm_id: 'f' }
  await assert.rejects(saveFarmParcel(store, { ...parcel, area_ha: 0 }), /superficie/i)
  await assert.rejects(saveFarmParcel(store, { ...parcel, zone_id: 'z', field_row_id: 'r' }), /zona/i)
  assert.equal((await saveFarmParcel(store, parcel)).area_ha, 3)
})

test('Belfiore e sezione censuaria distinguono particelle e rispettano il CSV precedente', () => {
  const csv=['foglio;particella;superficie;comune;codice_belfiore;sezione_censuaria',
    '01;02;1;Roma;h501;a','01;02;1;Roma;H501;B','01;02;1;Roma;H501;A',
    '01;02;1;Altro;H501;A','01;03;1;Roma;BAD;A','01;04;1;Roma;H501;?'].join('\n')
  const result=parseParcelCsv(csv,'')
  assert.deepEqual(result.rows.map(p=>[p.belfiore_code,p.census_section]),[['H501','A'],['H501','B']])
  assert.deepEqual(result.errors.map(e=>e.line),[4,5,6,7])
  assert.equal(parseParcelCsv('foglio;particella;superficie\n01;02;1','Roma').rows[0].belfiore_code,'')
})

test('aggiornare la vecchia anagrafica conserva i dettagli ed è possibile svuotare un campo esplicitamente', async () => {
  const store = { upsertFarmProfile: async (p: import('../../types/farmRegistry').FarmProfileInput) => ({...p,id:'azienda'}) }
  const base = { legal_name:'Azienda', cuaa:'00743110157', vat_number:'', address:'', municipality:'', province:'', istat_code:'' }
  assert.ok(!('notes' in await saveFarmProfile(store, base)))
  const saved = await saveFarmProfile(store, {...base, notes:'', certification_body:' Ente ', production_sectors:['Orticolo','Viticolo']})
  assert.equal(saved.notes,'')
  assert.equal(saved.certification_body,'Ente')
  assert.deepEqual(saved.production_sectors,['Orticolo','Viticolo'])
  await assert.rejects(saveFarmProfile(store,{...base,website:'javascript:alert(1)'}),/HTTP/)
})
