export const notebookSections = ['Riepilogo','Operazioni','Appezzamenti e colture','Magazzino','Monitoraggi','Operatori','Macchinari','Controlli','Anagrafiche e documenti','Piano di coltivazione'] as const
export const operationLabels = ['Semine','Trapianti','Trattamenti','Concimazioni','Irrigazioni','Lavorazioni','Raccolte'] as const
export type NotebookTab = typeof notebookSections[number] | typeof operationLabels[number]
export type NotebookLocation = { garden:string; year:number; parcel:string; tab:NotebookTab; detail:string }

export function readNotebook(params: Pick<URLSearchParams,'get'>, currentYear:number): NotebookLocation {
  const tab = [...notebookSections,...operationLabels].find(label=>label===params.get('tab')) ?? 'Riepilogo'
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
