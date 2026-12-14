import {calendarDate} from './qdcaCompliance'
export function functionalStatus(date?:string|null, today=calendarDate(new Date().toISOString())){
  if(!date || calendarDate(date)!==date)return 'Scadenza da verificare'
  return (date<today?'Scaduto il ':date===today?'Scade oggi · ':'Scade il ')+date
}
