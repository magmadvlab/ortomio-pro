import test from 'node:test'
import assert from 'node:assert/strict'
import { notebookHref, notebookMacroSections, notebookSectionFor, operationMenu, readNotebook } from '../../services/workspaceNavigation'

test('le nove macrovoci QdC hanno destinazioni distinte e riapribili nella stessa campagna', () => {
  assert.deepEqual(notebookMacroSections.map(item=>item.label), ['Azienda','Piano di coltivazione','Magazzini','Monitoraggi','Operazioni','Rintracciabilità','Controlli','Stampe','Elaborazioni'])
  for (const {tab} of notebookMacroSections) {
    const location={garden:'orto A',year:2025,parcel:'appezzamento B',tab,detail:''}
    assert.deepEqual(readNotebook(new URL(notebookHref(location),'http://localhost').searchParams,2026),location)
    assert.equal(notebookSectionFor(tab),tab)
  }
  for(const item of operationMenu) assert.equal(notebookSectionFor(item.tab),'Operazioni')
  assert.equal(notebookSectionFor('Anagrafiche e documenti'),'Azienda')
  assert.equal(notebookSectionFor('Macchinari'),'Azienda')
  assert.equal(notebookSectionFor('Operatori'),'Azienda')
  assert.equal(notebookSectionFor('Appezzamenti e colture'),'Piano di coltivazione')
  for(const tab of ['Magazzino','Magazzini']) assert.equal(readNotebook(new URLSearchParams({tab,detail:'fertilizzanti'}),2026).tab,'Magazzino')
})
