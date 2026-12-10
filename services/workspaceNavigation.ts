export const notebookMacroSections = [
  { tab: 'Azienda', label: 'Azienda' },
  { tab: 'Piano di coltivazione', label: 'Piano di coltivazione' },
  { tab: 'Magazzino', label: 'Magazzini' },
  { tab: 'Monitoraggi', label: 'Monitoraggi' },
  { tab: 'Operazioni', label: 'Operazioni' },
  { tab: 'Rintracciabilità', label: 'Rintracciabilità' },
  { tab: 'Controlli', label: 'Controlli' },
  { tab: 'Stampe', label: 'Stampe' },
  { tab: 'Elaborazioni', label: 'Elaborazioni' },
] as const
const secondarySections = ['Impostazioni','Riepilogo','Appezzamenti e colture','Operatori','Macchinari','Anagrafiche e documenti'] as const
export const notebookSections = [...secondarySections, ...notebookMacroSections.map(item=>item.tab)] as const
export const operationLabels = ['Semine','Trapianti','Trattamenti','Concimazioni','Irrigazioni','Lavorazioni','Raccolte'] as const
export const operationMenu = [
  { label: 'Trattamenti fitosanitari', tab: 'Trattamenti' },
  { label: 'Fertilizzazioni', tab: 'Concimazioni' },
  { label: 'Trattamenti corroboranti', tab: 'Trattamenti corroboranti' },
  { label: 'Distribuzione sostanze di base', tab: 'Distribuzione sostanze di base' },
  { label: 'Confusione sessuale / Disorientamento', tab: 'Confusione sessuale / Disorientamento' },
  { label: 'Concia sementi', tab: 'Concia sementi' },
  { label: 'Disinfestazione magazzini derrate', tab: 'Disinfestazione magazzini derrate' },
  { label: 'Trattamenti su Derrata', tab: 'Trattamenti su Derrata' },
  { label: 'Lancio ausiliari', tab: 'Lancio ausiliari' },
  { label: 'Semine', tab: 'Semine' },
  { label: 'Trapianti', tab: 'Trapianti' },
  { label: 'Sovesci / consociazioni / trasemine', tab: 'Sovesci / consociazioni / trasemine' },
  { label: 'Irrigazioni', tab: 'Irrigazioni' },
  { label: 'Altre operazioni colturali', tab: 'Lavorazioni' },
  { label: 'Raccolte', tab: 'Raccolte' },
  { label: 'Smaltimento rifiuti', tab: 'Smaltimento rifiuti' },
  { label: 'Calcola botte', tab: 'Calcola botte' },
] as const

export type NotebookTab = typeof notebookSections[number] | typeof operationMenu[number]['tab']
export type NotebookLocation = { garden:string; year:number; parcel:string; tab:NotebookTab; detail:string }

export function notebookSectionFor(tab: NotebookTab) {
  if (operationMenu.some(item => item.tab === tab)) return 'Operazioni'
  if (tab === 'Appezzamenti e colture') return 'Piano di coltivazione'
  if (tab === 'Anagrafiche e documenti' || tab === 'Operatori' || tab === 'Macchinari') return 'Azienda'
  return tab
}

export function readNotebook(params: Pick<URLSearchParams,'get'>, currentYear:number): NotebookLocation {
  const requested = params.get('tab')
  const tab = [...notebookSections,...operationMenu.map(item => item.tab)].find(label=>label===(requested === 'Magazzini' ? 'Magazzino' : requested)) ?? 'Riepilogo'
  const year = params.get('year') ?? ''
  return {garden:params.get('garden') ?? '', year:/^[12]\d{3}$/.test(year)?Number(year):currentYear,
    parcel:params.get('parcel') ?? '', tab, detail:params.get('detail') ?? ''}
}

export function notebookHref(location: Partial<NotebookLocation>) {
  const params = new URLSearchParams()
  for (const [key,value] of Object.entries(location)) if (value) params.set(key,String(value))
  return '/app/quaderno?' + params
}

export function entryKey(entry:{sourceTable:string;sourceId:string;kind:string}) {
  return [entry.sourceTable,entry.sourceId,entry.kind].join(':')
}

export function notebookReturn(value:string|null) {
  if (!value?.startsWith('/app/quaderno?')) return null
  return '/app/quaderno?' + new URLSearchParams(value.slice('/app/quaderno?'.length))
}

export function landQuery(garden:string, zone?:string|null, extra?:Record<string,string>) {
  return new URLSearchParams({garden,...(zone?{zone}:{}),...extra}).toString()
}
