import Link from 'next/link'
import { notebookHref, type NotebookLocation, type NotebookTab } from '@/services/workspaceNavigation'

type ReportLink = {label: string; href: string; description: string}

export function NotebookReports({ location, basic, archived = false }: {
  location: NotebookLocation; basic: boolean; archived?: boolean
}) {
  const notebook = (tab: NotebookTab, detail = '') => notebookHref({...location, tab, detail})
  const exportPage = (dataset: string) => '/app/export?' + new URLSearchParams({
    dataset, garden_id: location.garden, year: String(location.year), returnTo: notebookHref(location),
  })
  let links: ReportLink[]
  let notice = ''

  switch (location.tab) {
    case 'Rintracciabilità':
      links = [
        {label: 'Semine', href: notebook('Semine'), description: archived || basic ? 'Semine registrate nella campagna.' : 'Semine registrate e collegamenti agli scarichi di sementi.'},
        {label: 'Trapianti', href: notebook('Trapianti'), description: archived || basic ? 'Trapianti registrati nella campagna.' : 'Trapianti registrati e collegamenti ai lotti del vivaio.'},
        {label: 'Trattamenti fitosanitari', href: notebook('Trattamenti'), description: 'Unità produttive e lotto del prodotto, quando indicati nel trattamento.'},
        {label: 'Raccolte', href: notebook('Raccolte'), description: 'Date, colture e quantità delle raccolte registrate.'},
      ]
      if (!archived) links.push({
        label: 'Giacenze agrofarmaci', href: notebook('Magazzino', 'agrofarmaci'),
        description: 'Ricerca del lotto nelle giacenze attuali dell’orto.',
      })
      break
    case 'Stampe':
      links = basic ? [] : [
        {label: 'Quaderno di campagna', href: exportPage('campaign_notebook'), description: 'Seleziona PDF per stampare le operazioni salvate sul server per tutti gli appezzamenti della campagna.'},
        {label: 'Registro fitosanitario', href: exportPage('phyto_register_eu'), description: 'Seleziona PDF per stampare i trattamenti registrati sul server nella campagna.'},
      ]
      if (!archived) links.push({
        label: 'Stampa situazione magazzino', href: notebook('Magazzino', 'stampa'),
        description: 'Prospetto delle giacenze attuali dell’orto con il comando di stampa.',
      })
      if (basic) notice = 'Le esportazioni del Quaderno e del registro fitosanitario richiedono l’aggiornamento del database.'
      break
    case 'Elaborazioni':
      links = [
        {label: 'Appezzamenti e colture', href: notebook('Appezzamenti e colture'), description: 'Numero di operazioni e colture registrate per appezzamento nella campagna.'},
      ]
      if (!archived) links.push(
        {label: 'Impieghi per anno', href: notebook('Magazzino', 'anno'), description: 'Quantità di agrofarmaci impiegate nell’intera campagna.'},
        {label: 'Impieghi per unità produttiva', href: notebook('Magazzino', 'campo'), description: 'Quantità di agrofarmaci per unità produttiva, con gli impieghi non ripartibili indicati a parte.'},
      )
      break
    default:
      return null
  }

  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">{location.tab}</h2>
    {notice && <p className="text-sm text-amber-900">{notice}</p>}
    <ul className="divide-y divide-gray-200">{links.map(link =>
      <li key={link.href} className="py-3">
        <Link className="font-semibold text-teal-800 underline" href={link.href}>{link.label}</Link>
        <p className="mt-1 text-sm text-gray-600">{link.description}</p>
      </li>
    )}</ul>
  </section>
}
