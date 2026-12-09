export const notebookSections = ['Riepilogo','Operazioni','Appezzamenti e colture','Magazzino','Monitoraggi','Operatori','Macchinari','Controlli','Anagrafiche e documenti','Piano di coltivazione'] as const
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

export function readNotebook(params: Pick<URLSearchParams,'get'>, currentYear:number): NotebookLocation {
  const tab = [...notebookSections,...operationMenu.map(item => item.tab)].find(label=>label===params.get('tab')) ?? 'Riepilogo'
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
