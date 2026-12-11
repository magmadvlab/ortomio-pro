export const sqnpiSra01Heading = 'SRA01 - ACA 1 - produzione integrata'

export const notebookPrintProfiles = {
  'misura-214-basilicata': 'Misura 214 · Archivio Basilicata 2012',
  'csr-basilicata': 'CSR PAC 2023–2027 · Prospetto documentale Basilicata',
  'sqnpi': 'SQNPI · Prospetto delle registrazioni aziendali',
  'condizionalita': 'Condizionalità · Prospetto delle evidenze registrate',
  'contoterzisti': 'Modulo contoterzisti',
  'tracciatura-operazioni': 'Modulo tracciatura operazioni',
  'catasto-rotazioni': 'Stampa Catasto e rotazioni colturali',
} as const

export type NotebookPrintProfile = keyof typeof notebookPrintProfiles

export function isNotebookPrintProfile(value: string | null): value is NotebookPrintProfile {
  return value !== null && Object.hasOwn(notebookPrintProfiles, value)
}

export const regionalNotebookPrintProfiles = {
  'piemonte-sra24': 'Piemonte · SRA24 / ACA24',
  'lombardia': 'Lombardia',
} as const

export type RegionalNotebookPrintProfile = keyof typeof regionalNotebookPrintProfiles

export function isRegionalNotebookPrintProfile(value: string | null): value is RegionalNotebookPrintProfile {
  return value !== null && Object.hasOwn(regionalNotebookPrintProfiles, value)
}
