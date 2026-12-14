import test from 'node:test'
import assert from 'node:assert/strict'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadAuthorizedExportDataset, renderExportCsv } from '@/services/regulatoryExportService.server'

function diarySource(truncate = false) {
  const calls: unknown[][] = []
  const events = [
    { id: 'a', title: 'Nota', event_date: '2027-01-01', metadata: { results: { kg: 5 } }, payload: {} },
    { id: 'b', title: 'Nota', event_date: '2026-12-31', payload: { photos: ['private.jpg'] } },
  ]
  const db = {
    from(table: string) {
      assert.equal(table, 'diary_events')
      let after = ''
      const query = {
        select() { return this },
        eq(...args: unknown[]) { calls.push(args); return this },
        is(...args: unknown[]) { calls.push(args); return this },
        gte(...args: unknown[]) { calls.push(['gte', ...args]); return this },
        lte(...args: unknown[]) { calls.push(['lte', ...args]); return this },
        order(column: string) { assert.equal(column, 'id'); return this },
        limit() { return this },
        gt(column: string, value: string) { assert.equal(column,'id'); after = value; return this },
        then(resolve: (result: unknown) => void) {
          resolve({ count: 2, data: truncate && after ? [] : events.filter(e => e.id > after).slice(0,1), error: null })
        },
      }
      return query
    },
  }
  return { db: db as unknown as SupabaseClient, calls }
}

test('Diario · mantiene eventi distinti e dettagli storici con pagine ridotte', async () => {
  const { db, calls } = diarySource()
  const data = await loadAuthorizedExportDataset(db, { id: 'garden' }, 'diary', { from: '2026-12-31', to: '2027-01-01' })
  const filters = [['garden_id','garden'], ['status','active'], ['voided_at',null],
    ['gte','event_date','2026-12-31'], ['lte','event_date','2027-01-01']]
  assert.deepEqual(calls, [...filters, ...filters])
  assert.deepEqual(data.sourceTables, ['diary_events'])
  assert.deepEqual(data.rows.map(row => row.id), ['b','a'])
  assert.equal(data.rows[1].results, '{"kg":5}')
  assert.doesNotMatch(new TextDecoder().decode(renderExportCsv(data)), /private.jpg/)
})

test('Diario · rifiuta un export incompleto', async () => {
  await assert.rejects(loadAuthorizedExportDataset(diarySource(true).db, { id: 'garden' }, 'diary'), /diary_export_changed/)
})
