import test from 'node:test'
import assert from 'node:assert/strict'
import {nutrientMasses,notebookNutrientReport} from '../../services/notebookNutrients'

const first={dosage:40,dosage_unit:'kg',nitrogen_n:10,phosphorus_p:5,potassium_k:20}
const second={dosage:10000,dosage_unit:'g',nitrogen_n:20,phosphorus_p:10,potassium_k:0}
const row={...nutrientMasses([first,second],5000),sourceId:'one',sourceTable:'logs',kind:'Concimazione',parcelId:'campo',areaSqm:5000}
const total=(rows:Parameters<typeof notebookNutrientReport>[0])=>notebookNutrientReport(rows)?.rows.at(-2)?.[3]
test('Masse storiche, grammi e dosi per ettaro',()=>{
  assert.deepEqual(nutrientMasses([first,second],5000),{appliedNitrogenKg:6,appliedPhosphorusKg:3,appliedPotassiumKg:8})
  assert.equal(nutrientMasses([{...first,dosage_unit:'kg/ha'}],5000).appliedNitrogenKg,2)
  assert.equal(nutrientMasses([second],5000).appliedPotassiumKg,0)
})
test('Prodotto mancante, volume e titolo sconosciuto',()=>{
  assert.equal(nutrientMasses([first,undefined],5000).appliedNitrogenKg,null)
  assert.equal(nutrientMasses([{...first,dosage_unit:'L'}],5000).appliedNitrogenKg,null)
  assert.equal(nutrientMasses([first,{...second,potassium_k:null}],5000).appliedPotassiumKg,null)
})
test('Superficie unica su doppio riferimento, passaggi ripetuti e appezzamenti distinti',()=>{
  assert.match(total([row,row])!,/^N 12 kg\/ha/)
  assert.match(total([{...row,wholeParcel:true},{...row,sourceId:'two'}])!,/^N 24 kg\/ha/)
  assert.match(total([row,{...row,sourceId:'two',parcelId:'sud'}])!,/^N 12 kg\/ha/)
  assert.match(total([row,{...row,sourceId:'two'}])!,/Superficie unica non determinabile/)
  assert.match(total([{...row,areaSqm:null}])!,/N n.d./)
  assert.match(total([{...row,outsideSelection:true}])!,/N n.d./)
  assert.equal(notebookNutrientReport([{...row,voidedAt:'2025-01-02'}]),null)
})

test('Titolo da anidride fosforica e massa documentata per un liquido',()=>{
  const product={...first,dosage_unit:'L',book_detail:JSON.parse('{"phosphorus":"10","basis":"P2O5","totalUnit":"kg","declaredTotal":"50"}')}
  const mass=nutrientMasses([product],5000)
  assert.equal(mass.appliedNitrogenKg,5)
  assert.ok(Math.abs(mass.appliedPhosphorusKg!-2.1821)<0.0001)
  delete product.book_detail.basis
  assert.equal(nutrientMasses([product],5000).appliedPhosphorusKg,null)
})

test('Refluo pesato e miscela con fertilizzante ordinario sulla stessa area',()=>{
  const analysis={dryPercent:10,nitrogen:5,phosphorus:3,potassium:0}
  const slurry={dosage:200000,dosage_unit:'g'}
  const result=nutrientMasses([first,slurry],5000,[undefined,analysis])
  assert.deepEqual(result,{appliedNitrogenKg:5,appliedPhosphorusKg:2.6,appliedPotassiumKg:8})
  assert.match(total([{...row,...result}])!,/N 10 kg\/ha · P 5,2 kg\/ha · K 16 kg\/ha/)
})
test('Refluo volumetrico, densità assente, titolo mancante e sostanza secca nulla o zero',()=>{
  const liquid={...first,dosage:100000,dosage_unit:'ml'}
  const dry={dryPercent:10,nitrogen:5,densityKgL:1.2}
  const mass=nutrientMasses([liquid],5000,[dry])
  assert.ok(Math.abs(mass.appliedNitrogenKg!-0.6)<1e-12)
  assert.equal(mass.appliedPhosphorusKg,null)
  assert.equal(mass.appliedPotassiumKg,null)
  for(const unknown of [{...dry,densityKgL:undefined},{...dry,dryPercent:undefined}])
    assert.equal(nutrientMasses([liquid],5000,[unknown]).appliedNitrogenKg,null)
  assert.equal(nutrientMasses([liquid],5000,[{...dry,dryPercent:0}]).appliedNitrogenKg,0)
})
