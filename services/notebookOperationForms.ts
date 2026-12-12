type Field = [key: string, label: string, type?: 'number' | 'date' | 'boolean', optional?: boolean]
type OperationForm = { units: boolean; equipment?: boolean; fields: Field[] }

export function isOperationWaterField(key:string) {
  return key==='waterRate' || key==='waterTotal'
}

const water: Field[] = [
  ['waterRate', 'Volume d’acqua impiegato (hL/ha)', 'number', true],
  ['waterTotal', 'Totale acqua utilizzata (hL)', 'number', true],
]
const localized: Field = ['localized', 'Trattamento localizzato', 'boolean']
const agrochemical: Field = ['product', 'Agrofarmaci']
const seed: Field = ['seed', 'Sementi']
const seedLot: Field = ['seedLot', 'Codice lotto seme']

export const notebookOperationForms: Readonly<Record<string, OperationForm>> = {
  'Trattamenti corroboranti': { units: true, equipment: true, fields: [['product', 'Corroboranti'], ...water, localized] },
  'Distribuzione sostanze di base': { units: true, equipment: true, fields: [['product', 'Sostanze di base'], ...water, localized] },
  'Confusione sessuale / Disorientamento': { units: true, equipment: true, fields: [agrochemical, ...water] },
  'Concia sementi': { units: false, equipment: true, fields: [seed, agrochemical, ...water] },
  'Disinfestazione magazzini derrate': { units: false, fields: [agrochemical, ...water] },
  'Trattamenti su Derrata': { units: false, fields: [agrochemical, ...water, ['method', 'Metodo'], ['lot', 'Numero lotto']] },
  'Lancio ausiliari': { units: true, equipment: true, fields: [['product', 'Ausiliari (insetti utili)']] },
  Semine: { units: true, equipment: true, fields: [seed, seedLot, ['dressing', 'Prodotto usato per la concia', undefined, true], ['amount', 'Quantità media', 'number'], ['amountUnit', 'Unità di misura']] },
  Trapianti: { units: true, equipment: true, fields: [['seedling', 'Piantine']] },
  'Sovesci / consociazioni / trasemine': { units: true, equipment: true, fields: [seed, seedLot] },
  Irrigazioni: { units: true, equipment: true, fields: [['method', 'Modalità'], ['waterRate', 'Quantità acqua per ettaro (m³/ha)', 'number'],
    ['waterTotal', 'Quantità acqua totale (m³)', 'number'], ['localized', 'Irrigazione localizzata', 'boolean'],
    ['until', 'Fino al', 'date', true], ['frequency', 'Frequenza media', undefined, true]] },
  Lavorazioni: { units: true, equipment: true, fields: [['method', 'Tipologia di operazione']] },
  Raccolte: { units: true, equipment: true, fields: [['product', 'Prodotto raccolto'], ['quantity', 'Quantità raccolta', 'number'], ['unit', 'Unità di misura'], ['method', 'Tipo di raccolta'], ['workers', 'Numero operai', 'number'],
    ['babo', 'Grado Babo', 'number', true], ['malic', 'Acido malico', 'number', true], ['tartaric', 'Acido tartarico', 'number', true],
    ['ph', 'pH', 'number', true], ['anthocyanins', 'Antociani totali', 'number', true], ['polyphenols', 'Polifenoli totali', 'number', true],
    ['acidity', 'Acidità totale', 'number', true], ['quality', 'Parametro qualitativo principale', undefined, true],
    ['label', 'Numero etichetta', undefined, true]] },
  'Smaltimento rifiuti': { units: false, equipment: true, fields: [['method', 'Modalità di smaltimento'],
    ['recipient', 'Ente destinatario, se consegnato', undefined, true], ['amount', 'Quantità', 'number'],
    ['amountUnit', 'Unità di misura'], ['waste', 'Tipo di rifiuto']] },
  'Calcola botte': { units: false, fields: [['area', 'Superficie da trattare (ha)', 'number'], ['products', 'Prodotti, quantità e unità', undefined, true],
    ['width', 'Larghezza barra o interfila (m)', 'number'], ['capacity', 'Capacità botte (hL)', 'number'],
    ['nozzles', 'Numero ugelli', 'number'], ['flow', 'Portata per ugello (L/min)', 'number'], ['speed', 'Velocità (km/h)', 'number']] },
}

export function tankCalculation(area: number, width: number, capacity: number, nozzles: number, flow: number, speed: number) {
  if (![area, width, capacity, nozzles, flow, speed].every(value => Number.isFinite(value) && value > 0) || !Number.isInteger(nozzles))
    throw Error('Inserisci valori positivi e un numero intero di ugelli.')
  const waterLitres = area * 600 * nozzles * flow / (width * speed)
  const tanks = Math.ceil(waterLitres / (capacity * 100))
  const minutes = area * 600 / (width * speed)
  if (![waterLitres, tanks, minutes].every(Number.isFinite)) throw Error('Verifica i valori del calcolo.')
  return { waterLitres, tanks, minutes }
}
