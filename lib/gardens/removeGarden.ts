import type { Garden } from '@/types'

type Provider = { persistenceKind?: string, archiveGarden?: (id: string) => Promise<void>, deleteGarden(id: string): Promise<void> }

export async function removeGarden(provider: Provider, garden: Pick<Garden, 'id' | 'name'>) {
  const { id, name } = garden
  if (provider.persistenceKind === 'cloud' && !provider.archiveGarden) throw new Error('archive_unavailable')
  if (provider.archiveGarden) {
    if (!confirm('Archiviare “' + name + '”? Lo storico resterà consultabile nel Quaderno in sola lettura. I link per i committenti saranno revocati.')) return false
    await provider.archiveGarden(id)
  } else {
    if (!confirm('Eliminare definitivamente “' + name + '” e tutti i suoi dati?') ||
        !confirm('I dati eliminati non potranno essere recuperati. Confermi?')) return false
    await provider.deleteGarden(id)
  }
  try {
    for (const key of ['ortoActiveGardenId', 'ortoLastUsedGardenId']) {
      if (localStorage.getItem(key) === id) localStorage.removeItem(key)
    }
  } catch { /* Il browser può bloccare la memoria locale. */ }
  return true
}
