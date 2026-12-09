import type { NotebookEntry } from '../campaignNotebookService'
import { detailOf } from '../notebookChecks'

// Inventario locale delle sezioni storiche AGEA 21371/2024. Nessuna conversione nel tracciato ufficiale.
export function sectionInventory(entries:NotebookEntry[]){
  const live=entries.filter(e=>!e.details.voided_at)
  const treatments=live.filter(e=>e.kind==='Trattamento')
  const fertilizers=live.filter(e=>e.kind==='Concimazione')
  function countFertilizers(types:string[]){
    return fertilizers.filter(e=>types.includes((detailOf(e.details).fertilizerKind??'').toLowerCase())).length
  }
  return [
    ['Eventi colturali',live.filter(e=>['Semina','Trapianto','Raccolta'].includes(e.kind)).length],
    ['Trattamenti sulle colture',treatments.filter(e=>e.details.use_type==='superfici').length],
    ['Ambienti chiusi da riconciliare con i prodotti trattati',treatments.filter(e=>e.details.use_type==='ambiente_chiuso').length],
    ['Sementi',treatments.filter(e=>e.details.use_type==='sementi').length],
    ['Concimi organici',countFertilizers(['organic','organico'])],
    ['Concimi chimici e minerali',countFertilizers(['chemical','mineral','chimico','minerale'])],
    ['Irrigazioni',live.filter(e=>e.kind==='Irrigazione').length],
    ['Siti di stoccaggio',null],
    ['Trattamenti con macchina indicata',treatments.filter(e=>e.details.equipment_id||e.details.equipment_name).length],
    ['Trattamenti con operatore indicato',treatments.filter(e=>e.details.operator_id||e.details.operator_name).length]
  ] as const
}
