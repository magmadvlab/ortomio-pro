// Accesso in sola lettura al registro per la persona contraente (art. 4 Reg. UE 2023/564).
// Il token in chiaro esiste solo nella risposta di creazione. Nel database resta l'hash.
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

export async function createShare(db: Db, input: {
  gardenId: string; userId: string; label?: string | null; days: number | null; now?: Date
}) {
  const { days } = input
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > MAX_SHARE_DAYS)) throw new ShareError('invalid_share')
  const label = input.label?.trim().slice(0, 80) || null
  const token = randomBytes(32).toString('base64url')
  const expiresAt = days === null ? null : new Date((input.now ?? new Date()).getTime() + days * DAY).toISOString()
  const { data, error } = await db.from('notebook_shares')
    .insert({ garden_id: input.gardenId, user_id: input.userId, label, token_hash: hashShareToken(token), expires_at: expiresAt })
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
    .select('id,garden_id,user_id,expires_at,revoked_at').eq('token_hash', hashShareToken(token)).maybeSingle()
  if (error) throw new Error('share_lookup_failed')
  if (!data || data.revoked_at) return null
  if (data.expires_at && Date.parse(data.expires_at) <= now.getTime()) return null
  return { shareId: String(data.id), gardenId: String(data.garden_id), userId: String(data.user_id) }
}
