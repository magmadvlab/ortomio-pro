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
const threshold = survey.extend({
  areaId: z.uuid().optional(),
  kind: z.literal('soglia'),
  source: label,
  active: z.boolean(),
})
const reading = survey.extend({
  kind: z.literal('rilievo'),
  installationId: z.uuid().optional(),
  pending: z.boolean().optional(),
  variety: z.string().trim().max(200).optional(),
  cultivation: z.string().trim().max(200).optional(),
  start: z.iso.date().optional(),
  end: z.iso.date().optional(),
  trap: z.string().trim().max(200),
  lotId: z.string().max(200),
  thresholdId: z.union([z.uuid(), z.literal('')]),
})
const inspection = base.extend({
  kind: z.literal('ispezione'),
  parcels: z.array(label).optional(),
  operators: z.array(z.object({ id: label, name: label })).optional(),
  equipment: z.array(z.object({ id: label, name: label })).optional(),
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
const area = base.extend({
  kind: z.literal('area'),
  name: label,
  crop: label,
  pests: z.array(label).min(1),
  parcels: z.array(label).min(1),
})
const installation = base.extend({
  kind: z.literal('posa'),
  code: label,
  crop: label,
  pest: label,
  parcel: label,
  variety: z.string().trim().max(200),
  cultivation: z.string().trim().max(200),
  lotId: z.string().max(200),
  start: z.iso.date().optional(),
  end: z.iso.date().optional(),
})
const maintenance = base.extend({
  kind: z.literal('manutenzione'),
  installationId: z.uuid(),
  action: z.enum(['Rimozione', 'Sostituzione erogatore di feromone']),
})
const confirmation = base.extend({ kind: z.literal('conferma'), readingId: z.uuid() })
export type Installation = z.infer<typeof installation>
export type MonitoringArea = z.infer<typeof area>
const record = z.discriminatedUnion('kind', [
  threshold,
  reading,
  inspection,
  motivation,
  area,
  installation,
  maintenance,
  confirmation,
])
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
export function activeInstallations(records: MonitorRecord[], date: string) {
  const removed = new Set(
    records.flatMap((r) =>
      r.kind === 'manutenzione' && r.action === 'Rimozione' && r.date <= date ? [r.installationId] : [],
    ),
  )
  return records.filter((r): r is Installation => r.kind === 'posa' && r.date <= date && !removed.has(r.id))
}
export function appliesToParcel(r: MonitorRecord, parcel: string, records: MonitorRecord[]) {
  if (!parcel) return true
  if (r.kind === 'area') return r.parcels.includes(parcel)
  if (r.kind === 'ispezione' && r.parcels?.includes(parcel)) return true
  if (r.kind === 'soglia' && r.areaId)
    return records.some((a) => a.kind === 'area' && a.id === r.areaId && a.parcels.includes(parcel))
  return r.parcel === parcel || (r.kind === 'soglia' && !r.parcel)
}
const priority = (t: Threshold) => (t.areaId ? 1 : t.parcel ? 2 : 0)
export function applicableThreshold(records: MonitorRecord[], r: Reading) {
  let best: Threshold | undefined
  for (const t of records) {
    if (
      t.kind !== 'soglia' ||
      t.date > r.date ||
      t.date.slice(0, 4) !== r.date.slice(0, 4) ||
      ((t.parcel || t.areaId) && (!r.parcel || !appliesToParcel(t, r.parcel, records))) ||
      t.method !== r.method ||
      normalize(t.crop) !== normalize(r.crop) ||
      normalize(t.pest) !== normalize(r.pest)
    )
      continue
    if (!best || priority(t) > priority(best) || (priority(t) === priority(best) && t.date >= best.date))
      best = t
  }
  return best?.active ? best : undefined
}
export function addMonitoring(records: MonitorRecord[], input: MonitorRecord, year: number, today: string) {
  const result = record.safeParse(input)
  if (!result.success) throw Error('Verifica i campi del modulo.')
  const r = result.data
  if (!r.date.startsWith(year + '-') || (!['soglia', 'area'].includes(r.kind) && r.date > today))
    throw Error('Verifica la data e la campagna selezionata.')
  if (
    r.kind === 'area' &&
    (r.parcel ||
      new Set(r.parcels).size !== r.parcels.length ||
      records.some(
        (a) =>
          a.kind === 'area' &&
          a.date.startsWith(year + '-') &&
          normalize(a.crop) === normalize(r.crop) &&
          a.pests.some((p) => r.pests.some((q) => normalize(q) === normalize(p))) &&
          a.parcels.some((id) => r.parcels.includes(id)),
      ))
  )
    throw Error(
      'Verifica i campi: per coltura e avversità un campo appartiene a una sola area nella campagna.',
    )
  if (
    r.kind === 'soglia' &&
    r.areaId &&
    (r.parcel ||
      !records.some(
        (a) =>
          a.kind === 'area' &&
          a.id === r.areaId &&
          a.date <= r.date &&
          a.date.startsWith(year + '-') &&
          normalize(a.crop) === normalize(r.crop) &&
          a.pests.some((p) => normalize(p) === normalize(r.pest)),
      ))
  )
    throw Error('Scegli un’area valida per data, coltura e avversità.')
  if (r.kind === 'posa') {
    if ((r.start && r.start > r.date) || (r.end && r.end < r.date))
      throw Error('La posa deve ricadere nel periodo di coltivazione indicato.')
    if (
      records.some(
        (i) =>
          i.kind === 'posa' &&
          i.parcel === r.parcel &&
          normalize(i.code) === normalize(r.code) &&
          !records.some(
            (e) =>
              e.kind === 'manutenzione' &&
              e.installationId === i.id &&
              e.action === 'Rimozione' &&
              e.date <= r.date,
          ),
      )
    )
      throw Error('Codice trappola già utilizzato in questo campo e periodo.')
  }
  if (r.kind === 'manutenzione') {
    if (!activeInstallations(records, r.date).some((i) => i.id === r.installationId && i.parcel === r.parcel))
      throw Error('La trappola deve essere installata nel campo alla data indicata.')
    if (
      r.action === 'Rimozione' &&
      records.some(
        (e) =>
          (e.kind === 'manutenzione' || e.kind === 'rilievo') &&
          e.installationId === r.installationId &&
          (e.date > r.date || (e.kind === 'manutenzione' && e.action === 'Rimozione')),
      )
    )
      throw Error('Verifica i movimenti e i rilievi già presenti prima di rimuovere la trappola.')
  }
  if (
    r.kind === 'conferma' &&
    (!records.some(
      (e) =>
        e.kind === 'rilievo' &&
        e.id === r.readingId &&
        e.pending &&
        e.parcel === r.parcel &&
        e.date <= r.date,
    ) ||
      records.some((e) => e.kind === 'conferma' && e.readingId === r.readingId))
  )
    throw Error('Verifica rilievo e data di conferma.')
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
    if ((r.start && r.start > r.date) || (r.end && r.end < r.date))
      throw Error('Verifica il periodo di coltivazione del rilievo.')
    if (r.method === 'trappola' && !r.trap) throw Error('Indica il codice della trappola controllata.')
    if (r.method === 'visivo' && (r.trap || r.lotId)) throw Error('Verifica il tipo di rilievo.')
    if (r.method === 'trappola') {
      const known = records.filter(
        (i): i is Installation =>
          i.kind === 'posa' && i.parcel === r.parcel && normalize(i.code) === normalize(r.trap),
      )
      if (known.length || r.installationId) {
        const trap = activeInstallations(records, r.date).find(
          (i) => known.some((k) => k.id === i.id) && (!r.installationId || i.id === r.installationId),
        )
        if (!trap || normalize(trap.crop) !== normalize(r.crop) || normalize(trap.pest) !== normalize(r.pest))
          throw Error('Verifica data, campo, coltura e avversità della trappola installata.')
        r.installationId = trap.id
        r.variety = trap.variety
        r.lotId = trap.lotId
      }
    } else if (r.installationId) throw Error('Seleziona un rilievo per trappola.')
    r.thresholdId = applicableThreshold(records, r)?.id ?? ''
  }
  if (
    r.kind === 'ispezione' &&
    r.readingId &&
    !records.some(
      (e) =>
        e.id === r.readingId &&
        e.kind === 'rilievo' &&
        (e.parcel === r.parcel || !!r.parcels?.includes(e.parcel)) &&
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
