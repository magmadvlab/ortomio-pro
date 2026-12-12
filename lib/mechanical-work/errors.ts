export function mechanicalWriteError(error: unknown, fallback: string) {
  const message = error && typeof error === 'object' && 'message' in error ? error.message : ''
  if (message === 'mechanical_campaign_closed') return 'Annata chiusa. Riaprila nel registro Lavorazioni prima di modificare i dati.'
  if (message === 'archived_garden_read_only') return 'Terreno archiviato. Le lavorazioni sono in sola lettura.'
  return fallback
}
