/** Pure dry-run reconciliation. No storage writes; callers must enforce tenant scope server-side. */
export type LegacyRecord<T> = { id: string; value: T }
export type Reconciliation<T> = {
  pending: LegacyRecord<T>[]
  identical: LegacyRecord<T>[]
  conflicts: { local: LegacyRecord<T>; remote: LegacyRecord<T>[]; reason: 'id' | 'identity' | 'local-duplicate' }[]
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value !== null && typeof value === 'object') {
    const row = value as Record<string, unknown>
    return '{' + Object.keys(row).sort().map(key => JSON.stringify(key) + ':' + canonical(row[key])).join(',') + '}'
  }
  return JSON.stringify(value) ?? 'undefined'
}
/** Inputs must already be validated JSON records from one authorized scope. */
export function reconcileLegacy<T>(
  local: readonly LegacyRecord<T>[], remote: readonly LegacyRecord<T>[],
  identity: (value: T) => string | undefined,
): Reconciliation<T> {
  const result: Reconciliation<T> = { pending: [], identical: [], conflicts: [] }
  for (const row of local) {
    const key = identity(row.value)
    const sameIdentity = (other: LegacyRecord<T>) => key !== undefined && key === identity(other.value)
    const duplicates = local.filter(other => other.id === row.id || sameIdentity(other))
    if (duplicates.length > 1) {
      result.conflicts.push({ local: row, remote: [], reason: 'local-duplicate' })
      continue
    }
    const matches = remote.filter(other => other.id === row.id || sameIdentity(other))
    if (!matches.length) result.pending.push(row)
    else if (matches.length === 1 && matches[0].id === row.id && canonical(matches[0].value) === canonical(row.value)) result.identical.push(row)
    else result.conflicts.push({ local: row, remote: matches, reason: matches.some(other => other.id === row.id) ? 'id' : 'identity' })
  }
  return result
}
