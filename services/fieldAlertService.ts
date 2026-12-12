import type { FieldAlert } from '@/types/fieldAlerts';

// Do not reuse a previous user's results or bypass a fresh authorization check.
export async function getFieldAlerts(
  gardenId:string, supabaseFunctionsUrl:string, accessToken?:string
): Promise<FieldAlert[]> {
  if(!accessToken)return []
  try {
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
    const res = await fetch(`${supabaseFunctionsUrl}/compute-field-alerts`, {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ gardenId }),
    });

    if (!res.ok) return [];

    const { alerts } = await res.json() as { alerts: FieldAlert[] };
    if (!Array.isArray(alerts) || alerts.some(a=>!a || a.gardenId!==gardenId || typeof a.message!=='string')) return [];
    return alerts;
  } catch {
    return [];
  }
}
