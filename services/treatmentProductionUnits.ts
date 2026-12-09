export function orderedUnitIds(ids: readonly string[]): string[] {
  return [...new Set(ids)].sort()
}

export function sameTreatmentUnits(left?: string[] | null, right?: string[] | null): boolean {
  const a = orderedUnitIds(left ?? [])
  const b = orderedUnitIds(right ?? [])
  return a.length === b.length && a.every((id, i) => id === b[i])
}

export function checkTreatmentUnitSchema(error: { code?: string; message?: string }) {
  if (['42703', 'PGRST204'].includes(error.code ?? '') && error.message?.includes('production_unit_ids')) {
    throw new Error('Il database non supporta ancora il collegamento alle unità produttive. Operazione non salvata.')
  }
}
