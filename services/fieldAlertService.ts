import type { FieldAlert } from '@/types/fieldAlerts';

interface CacheEntry {
  alerts: FieldAlert[]
  ts: number
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minuti
const cache = new Map<string, CacheEntry>();

export function clearFieldAlertsCache(): void {
  cache.clear();
}

export async function getFieldAlerts(
  gardenId: string,
  supabaseFunctionsUrl: string
): Promise<FieldAlert[]> {
  const cached = cache.get(gardenId);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.alerts;
  }

  try {
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
    const res = await fetch(`${supabaseFunctionsUrl}/compute-field-alerts`, {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
      body: JSON.stringify({ gardenId }),
    });

    if (!res.ok) return [];

    const { alerts } = await res.json() as { alerts: FieldAlert[] };
    if (!Array.isArray(alerts) || alerts.some(a=>!a || a.gardenId!==gardenId || typeof a.message!=='string')) return [];
    cache.set(gardenId, { alerts, ts: Date.now() });
    return alerts;
  } catch {
    return [];
  }
}
