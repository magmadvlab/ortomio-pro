import Link from 'next/link'
import { directoryTab, type DirectorySection } from '@/services/notebookDirectory'
import { notebookHref, type NotebookLocation } from '@/services/workspaceNavigation'

export const companySections = [
  { title: 'Anagrafica azienda', detail: 'farm_profiles', description: 'Denominazione, CUAA e sede aziendale.' },
  { title: 'Gestione documenti', detail: 'documents', description: 'Fascicolo, allegati e documenti sostitutivi.' },
  { title: 'Isole aziendali / Poderi / Lotti', detail: 'farm_estates', description: 'Poderi e unità produttive associate. La gestione separata di isole e lotti è da completare.' },
  { title: 'Operatori', detail: 'farm_operators', description: 'Nominativi, patentini e scadenze.' },
  { title: 'Contoterzisti', detail: 'contractors', description: 'Fornitori che eseguono lavorazioni per conto dell’azienda.' },
  { title: 'Macchine e attrezzi', detail: 'farm_equipment', description: 'Tipologia, targa o matricola e ultima taratura.' },
  { title: 'Fornitori', detail: 'certified_suppliers', description: 'Nominativi, tipo di fornitura e stato di approvazione.' },
] as const satisfies readonly { title: string; detail: DirectorySection | 'documents'; description: string }[]

export function NotebookCompany({ location }: { location: NotebookLocation }) {
  const href = (detail: string) => notebookHref({ ...location, tab: directoryTab, detail })
  return <section aria-labelledby="quaderno-azienda" className="space-y-3">
    <h2 id="quaderno-azienda" className="text-xl font-semibold">Azienda</h2>
    <ul className="divide-y rounded-xl border bg-white">
      {companySections.map(item => <li key={item.detail} className="space-y-1 px-4 py-3">
        <Link className="font-semibold text-teal-800 underline" href={href(item.detail)}>{item.title}</Link>
        <p className="text-sm text-gray-600">{item.description}</p>
        {item.detail === 'farm_estates' && <Link className="inline-block text-sm text-teal-800 underline" href={href('farm_parcels')}>
          Unità produttive e appezzamenti
        </Link>}
      </li>)}
    </ul>
  </section>
}
