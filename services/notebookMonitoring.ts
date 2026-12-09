import { z } from 'zod'

export const monitoringSections = {
  soglie: 'Gestione soglie di intervento',
  rilievi: 'Trappole e rilievi visivi',
  ispezioni: 'Ispezione in campo',
} as const
export const methods = {
  trappola: 'Catture per trappola al controllo',
  visivo: 'Piante colpite (%)',
} as const
export const findings = ['Nessuna anomalia', 'Da ricontrollare', 'Anomalia rilevata'] as const
const label = z.string().trim().min(1).max(200)
const base = z.object({ id: z.uuid(), date: z.iso.date(), parcel: z.string().max(200) })
const survey = base.extend({
  crop: label,
  pest: label,
  method: z.enum(['trappola', 'visivo']),
  value: z.number().finite().nonnegative(),
})
const threshold = survey.extend({ kind: z.literal('soglia'), source: label, active: z.boolean() })
const reading = survey.extend({
  kind: z.literal('rilievo'),
  trap: z.string().trim().max(200),
  lotId: z.string().max(200),
  thresholdId: z.union([z.uuid(), z.literal('')]),
})
const inspection = base.extend({
  kind: z.literal('ispezione'),
  finding: z.enum(findings),
  notes: z.string().trim().min(1).max(1500),
  readingId: z.union([z.uuid(), z.literal('')]),
  scouting: z.object({ id: label, title: label }).nullable(),
})
const motivation = base.extend({
  kind: z.literal('motivazione'),
  treatmentId: z.uuid(),
  revision: z.number().int().nonnegative(),
  crop: z.string(),
  readingId: z.uuid(),
})
export type TreatmentLink = z.infer<typeof motivation>
const record = z.discriminatedUnion('kind', [threshold, reading, inspection, motivation])
export type MonitorRecord = z.infer<typeof record>
export type Threshold = z.infer<typeof threshold>
export type Reading = z.infer<typeof reading>
const archive = z.object({ version: z.literal(1), records: z.array(record) })
export function readMonitoring(raw: string | null): MonitorRecord[] {
  return raw === null ? [] : archive.parse(JSON.parse(raw)).records
}
export function monitoringKey(user: string, garden: string) {
  return 'ortomio:qdc:monitoraggi:v1:' + JSON.stringify([user, garden])
}
const normalize = (s: string) => s.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('it')
export function canLinkReading(
  r: MonitorRecord,
  treatment: Pick<TreatmentLink, 'date' | 'parcel' | 'crop'>,
): r is Reading {
  return (
    r.kind === 'rilievo' &&
    r.date <= treatment.date &&
    (!r.parcel || r.parcel === treatment.parcel) &&
    (!treatment.crop || normalize(r.crop) === normalize(treatment.crop))
  )
}
export function applicableThreshold(records: MonitorRecord[], r: Reading) {
  let best: Threshold | undefined
  for (const t of records) {
    if (
      t.kind !== 'soglia' ||
      t.date > r.date ||
      t.date.slice(0, 4) !== r.date.slice(0, 4) ||
      (t.parcel && t.parcel !== r.parcel) ||
      t.method !== r.method ||
      normalize(t.crop) !== normalize(r.crop) ||
      normalize(t.pest) !== normalize(r.pest)
    )
      continue
    if (!best || (t.parcel && !best.parcel) || (t.parcel === best.parcel && t.date >= best.date)) best = t
  }
  return best?.active ? best : undefined
}
export function addMonitoring(records: MonitorRecord[], input: MonitorRecord, year: number, today: string) {
  const result = record.safeParse(input)
  if (!result.success) throw Error('Verifica i campi del modulo.')
  const r = result.data
  if (!r.date.startsWith(year + '-') || (r.kind !== 'soglia' && r.date > today))
    throw Error('Verifica la data e la campagna selezionata.')
  if (r.kind === 'motivazione') {
    if (!records.some((e) => e.id === r.readingId && canLinkReading(e, r)))
      throw Error('Seleziona un rilievo compatibile effettuato entro la data del trattamento.')
    if (
      records.some(
        (e) =>
          e.kind === 'motivazione' &&
          e.treatmentId === r.treatmentId &&
          e.revision === r.revision &&
          e.readingId === r.readingId,
      )
    )
      throw Error('Rilievo già collegato a questa versione del trattamento.')
  }
  if (
    (r.kind === 'soglia' || r.kind === 'rilievo') &&
    (r.method === 'visivo' ? r.value > 100 : !Number.isSafeInteger(r.value))
  )
    throw Error('Inserisci una percentuale tra 0 e 100 oppure un numero intero di catture.')
  if (r.kind === 'rilievo') {
    if (r.method === 'trappola' && !r.trap) throw Error('Indica il codice della trappola controllata.')
    if (r.method === 'visivo' && (r.trap || r.lotId)) throw Error('Verifica il tipo di rilievo.')
    r.thresholdId = applicableThreshold(records, r)?.id ?? ''
  }
  if (
    r.kind === 'ispezione' &&
    r.readingId &&
    !records.some(
      (e) =>
        e.id === r.readingId &&
        e.kind === 'rilievo' &&
        e.parcel === r.parcel &&
        e.date <= r.date &&
        e.date.startsWith(year + '-'),
    )
  )
    throw Error('Seleziona un rilievo dello stesso campo, già registrato alla data dell’ispezione.')
  if (
    r.kind === 'ispezione' &&
    r.scouting &&
    records.some((e) => e.kind === 'ispezione' && e.scouting?.id === r.scouting!.id)
  )
    throw Error('È già presente un verbale per questo scouting.')
  if (records.some((e) => e.id === r.id)) throw Error('Registrazione già presente.')
  return [...records, r]
}
