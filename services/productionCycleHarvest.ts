import { preHarvestDays } from './preHarvestInterval'
import { matchesNotebookParcel, type NotebookEntry } from './campaignNotebookService'

export function earliestCycleHarvest(
  entries: readonly NotebookEntry[],
  parcel: string,
  start: string,
  end: string,
  expectedHarvest: string,
) {
  let earliest = expectedHarvest
  let incomplete = false
  for (const entry of entries) {
    if (entry.kind !== 'Trattamento' || entry.details.voided_at ||
      !matchesNotebookParcel(entry,parcel) || entry.date < start || entry.date > end) continue
    const days = preHarvestDays(entry.details.pre_harvest_interval_days)
    if (days === null) {
      incomplete = true
      continue
    }
    const applied = Date.parse(entry.date + 'T00:00:00Z')
    if (!Number.isFinite(applied)) {incomplete=true;continue}
    const allowed = new Date(applied+days*86_400_000).toISOString().slice(0,10)
    if (allowed > earliest) earliest = allowed
  }
  return {earliest,incomplete}
}
