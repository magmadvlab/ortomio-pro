// Accesso in sola lettura al registro per la persona contraente (art. 4 Reg. UE 2023/564).
// Il token in chiaro esiste solo nella risposta di creazione. Nel database resta l'hash.
import { z } from 'zod'
import type { ExportEnvelope } from './regulatoryExportService.server'
import { createHash, randomBytes } from 'node:crypto'

export const MAX_SHARE_DAYS = 365
const DAY = 86400000
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/

export class ShareError extends Error {
  constructor(public readonly code: 'invalid_share') { super(code); this.name = 'ShareError' }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- client Supabase o doppio di test
type Db = { from(table: string): any }
export type ShareSummary = {
  id: string; label: string | null; expires_at: string | null; revoked_at: string | null
  last_read_at: string | null; read_count: number; created_at: string
}

export const hashShareToken = (token: string) => createHash('sha256').update(token).digest('hex')

const periodSchema = z.object({ from: z.iso.date(), to: z.iso.date() }).refine(d => d.from <= d.to)
const scopeSchema = z.object({
  treatmentIds: z.array(z.uuid()).min(1).max(1000).refine(ids => new Set(ids).size === ids.length),
}).and(periodSchema)
type Scope = z.infer<typeof scopeSchema>

export async function shareCandidates(db: Db, input: { gardenId: string; userId: string; from: string; to: string }, ids?: string[]) {
  if (!periodSchema.safeParse(input).success) throw new ShareError('invalid_share')
  const rows = []
  for(let offset=0;offset<(ids?.length??1001);offset+=100) {
    let query = db.from('treatment_register').select('id,treatment_date,product_name,crop_name,parcel_label')
      .eq('garden_id', input.gardenId).eq('user_id', input.userId).is('voided_at', null)
      .gte('treatment_date', input.from).lte('treatment_date', input.to)
    if (ids) query = query.in('id', ids.slice(offset,offset+100))
    query=query.order('treatment_date', { ascending: false }).order('id')
    const { data, error } = await (ids ? query.limit(100) : query.range(offset,offset+99))
    if (error) throw new Error('share_candidates_failed')
    rows.push(...(data??[]))
    if(!ids && (data?.length??0)<100)break
  }
  return rows
}

export async function createShare(db: Db, input: Scope & {
  gardenId: string; userId: string; label?: string | null; days: number; now?: Date
}) {
  const { days } = input
  if (!scopeSchema.safeParse(input).success || !Number.isInteger(days) || days < 1 || days > MAX_SHARE_DAYS)
    throw new ShareError('invalid_share')
  const candidates = await shareCandidates(db, input, input.treatmentIds)
  if (candidates.length !== input.treatmentIds.length) throw new ShareError('invalid_share')
  const label = input.label?.trim().slice(0, 80) || null
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date((input.now ?? new Date()).getTime() + days * DAY).toISOString()
  const { data, error } = await db.from('notebook_shares')
    .insert({ garden_id: input.gardenId, user_id: input.userId, label, period_from: input.from, period_to: input.to,
      treatment_ids: input.treatmentIds, token_hash: hashShareToken(token), expires_at: expiresAt })
    .select('id').single()
  if (error || !data) throw new Error('share_create_failed')
  return { id: String(data.id), token, expiresAt }
}

export async function listShares(db: Db, input: { gardenId: string; userId: string }): Promise<ShareSummary[]> {
  const { data, error } = await db.from('notebook_shares')
    .select('id,label,expires_at,revoked_at,last_read_at,read_count,created_at')
    .eq('garden_id', input.gardenId).eq('user_id', input.userId).order('created_at', { ascending: false })
  if (error) throw new Error('share_list_failed')
  return data ?? []
}

export async function revokeShare(db: Db, input: { id: string; userId: string; now?: Date }) {
  const { data, error } = await db.from('notebook_shares')
    .update({ revoked_at: (input.now ?? new Date()).toISOString() })
    .eq('id', input.id).eq('user_id', input.userId).is('revoked_at', null).select('id')
  if (error) throw new Error('share_revoke_failed')
  return (data?.length ?? 0) > 0
}

/** Restituisce orto e titolare se il link è valido, altrimenti null (stessa risposta per ogni motivo). */
export async function resolveShare(db: Db, token: string, now = new Date()) {
  if (!TOKEN_FORMAT.test(token)) return null
  const { data, error } = await db.from('notebook_shares')
    .select('id,garden_id,user_id,expires_at,revoked_at,period_from,period_to,treatment_ids').eq('token_hash', hashShareToken(token)).maybeSingle()
  if (error) throw new Error('share_lookup_failed')
  if (!data || data.revoked_at) return null
  if (!(Date.parse(data.expires_at) > now.getTime())) return null
  const scope = scopeSchema.safeParse({from:data.period_from, to:data.period_to, treatmentIds:data.treatment_ids})
  if (!scope.success) return null
  return { ...scope.data, shareId: String(data.id), gardenId: String(data.garden_id), userId: String(data.user_id) }
}

// Solo campi tecnici. Le nuove colonne restano escluse finché non vengono valutate.
const publicFields = new Set([
  'date','kind','title','sourceTable','parcel','crop','time','eppo','bbch','product',
  'registrationNumber','activeIngredient','lot','targetPest','dose','doseUnit','areaSqm','mixtureLiters',
  'method','intervalDays','revision','areaIdentificationMethod','surfaceType','hectares','quantityPerHa',
  'quantityPerHaUnit','useType','structureRef','structureVolumeM3','structureSurfaceM2','quantityPerUnit',
  'quantityPerUnitUnit','seedQuantity','seedQuantityUnit','seedLotCode',
])

export function sharedExport(envelope: ExportEnvelope, scope: Scope): ExportEnvelope {
  // Identificativo stabile all'interno della selezione, senza esportare la chiave del database.
  const ids = new Map(scope.treatmentIds.map((id, i) => [id, 'intervento-' + (i + 1)]))
  const rows = envelope.rows.filter(row =>
    row.sourceTable === 'treatment_register' && !row.voidedAt && ids.has(String(row.sourceId)) &&
    typeof row.date === 'string' && row.date >= scope.from && row.date <= scope.to
  ).map(row => Object.fromEntries(Object.entries(row).map(([field, value]) => [
    field, field === 'sourceId' ? ids.get(String(value))! :
      publicFields.has(field) ? value : field === 'warnings' || field === 'parcelId' ? '' : null,
  ])))
  return { ...envelope, gardenId: 'condiviso', gardenName: 'Registro condiviso', sourceTables: ['treatment_register'],
    period: {from: scope.from, to: scope.to}, rows }
}
