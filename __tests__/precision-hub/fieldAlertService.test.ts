import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Mock fetch globale
let lastFetchUrl = '';
let mockAlerts = [
  { gardenId: 'g1', category: 'water' as const, severity: 'warning' as const,
    message: 'Test', computedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 30 * 60000).toISOString() }
];

global.fetch = async (input: RequestInfo | URL) => {
  lastFetchUrl = input.toString();
  return {
    ok: true,
    json: async () => ({ alerts: mockAlerts, fromCache: false, computedAt: new Date().toISOString() }),
  } as Response;
};

// Import DOPO il mock fetch
const { getFieldAlerts } = await import('../../services/fieldAlertService');

describe('fieldAlertService', () => {
  beforeEach(() => {
    lastFetchUrl = '';
  });

  test('fetches alerts on first call', async () => {
    const alerts = await getFieldAlerts('g1', 'http://localhost:54321','session-1');
    assert.equal(alerts.length, 1);
    assert.ok(lastFetchUrl.includes('compute-field-alerts'));
  });

  test('rechecks access when the same garden is reopened', async () => {
    await getFieldAlerts('g1', 'http://localhost:54321','session-1');
    lastFetchUrl = '';
    const alerts = await getFieldAlerts('g1', 'http://localhost:54321','session-1');
    assert.equal(alerts.length, 1);
    assert.ok(lastFetchUrl.includes('compute-field-alerts')); // nessuna fetch
  });

  test('fetches fresh data for different gardenId', async () => {
    await getFieldAlerts('g1', 'http://localhost:54321','session-1');
    lastFetchUrl = '';
    const foreign = await getFieldAlerts('g2', 'http://localhost:54321','session-1');
    assert.deepEqual(foreign, []);
    assert.ok(lastFetchUrl.includes('compute-field-alerts'));
  });
  test('no anonymous request',async()=>{
    assert.deepEqual(await getFieldAlerts('g1','http://localhost:54321'),[])
    assert.equal(lastFetchUrl,'')
  })
});
