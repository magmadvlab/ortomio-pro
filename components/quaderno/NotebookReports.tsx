import {campaignPeriod} from '@/services/notebookCampaign'
import { notebookPrintProfiles } from '@/services/notebookPrintProfiles'
import { basilicataPrintProfiles } from '@/services/basilicataPrintProfiles'
import Link from 'next/link'
import { notebookHref, type NotebookLocation, type NotebookTab } from '@/services/workspaceNavigation'

type ReportLink = {label: string; href: string; description: string}

function EmergencyContacts() {
  const callClass = 'inline-flex min-h-11 items-center rounded-lg border px-3 font-semibold underline'
  return <section aria-labelledby="numeri-utili" className="space-y-3 rounded-xl border p-4">
    <h3 id="numeri-utili" className="font-semibold">Numeri utili e Centri Antiveleni</h3>
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-2 rounded-lg bg-red-50 p-3 text-red-950">
        <h4 className="font-semibold">Emergenza o persona in pericolo</h4>
        <a className={callClass} href="tel:112">Chiama il 112</a>
        <p className="text-sm">Numero unico di emergenza. Puoi usarlo per richiedere soccorso sanitario.</p>
      </div>
      <div className="space-y-2 rounded-lg bg-teal-50 p-3 text-teal-950">
        <h4 className="font-semibold">Sospetta intossicazione</h4>
        <a className={callClass} href="tel:+390266101029">Chiama il Centro Antiveleni · 02 6610 1029</a>
        <p className="text-sm">Niguarda, Milano. Consulenza tossicologica per il pubblico in tutta Italia, 24 ore su 24.</p>
      </div>
    </div>
    <p className="text-sm">Per altri riferimenti consulta <a className="underline" href="https://preparatipericolosi.iss.it/cav.aspx">l’elenco dei Centri Antiveleni dell’ISS</a>.</p>
    <p className="text-sm text-gray-600">
      Fonti ufficiali · <a className="underline" href="https://www.interno.gov.it/it/notizie/online-nuovo-portale-numero-unico-emergenza-112">Ministero dell’Interno</a>
      {' · '}<a className="underline" href="https://www.ospedaleniguarda.it/in-evidenza/leggi/centro-antiveleni">Ospedale Niguarda</a>
    </p>
  </section>
}

export function NotebookReports({ location, basic, period=campaignPeriod(location.year), archived = false }: {
  location: NotebookLocation; basic: boolean; period?:ReturnType<typeof campaignPeriod>; archived?: boolean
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
        {label: 'Partite di produzione', href: notebook('Rintracciabilità', 'partite'), description: 'Produzioni aziendali, partite in ingresso e uscite con DDT.'},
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
        ...Object.entries(basilicataPrintProfiles).map(([profile,{label}])=>({
          label, href: '/api/export/pdf?' + new URLSearchParams({
            dataset:'campaign_notebook', profile, garden_id:location.garden,
            ...period,
          }), description:'Scarica il prospetto delle registrazioni della campagna selezionata.',
        })),
        ...Object.entries(notebookPrintProfiles).map(([profile,label])=>({
          label, href: '/api/export/pdf?' + new URLSearchParams({
            dataset:'campaign_notebook', profile, garden_id:location.garden,
            ...(profile==='misura-214-basilicata' ? campaignPeriod(2012) : period),
          }), description:profile==='misura-214-basilicata' ? 'Scarica il PDF delle registrazioni di archivio per il 2012.'
            : 'Scarica il PDF per la campagna selezionata.',
        })),
      ]
      if (!archived) links.push({
        label: 'Stampa situazione magazzino', href: notebook('Magazzino', 'stampa'),
        description: 'Prospetto delle giacenze attuali dell’orto con il comando di stampa.',
      })
      if (basic) notice = 'Le esportazioni del Quaderno e del registro fitosanitario richiedono l’aggiornamento del database.'
      break
    case 'Elaborazioni':
      links = [
        {label: 'Calcolo costi colturali', href: notebook('Elaborazioni', 'costi'), description: 'Consulta le stime dei costi ricavate dalle operazioni registrate.'},
        {label: 'Statistiche', href: notebook('Elaborazioni', 'statistiche'), description: 'Filtra unità produttive e interventi, visualizza i risultati ed esportali in Excel.'},
        {label: 'Importa piano colturale', href: notebook('Elaborazioni', 'importa-piano'), description: 'Verifica un CSV in anteprima e aggiungi i cicli alle unità produttive.'},
        {label: 'Esportazioni Regione', href: notebook('Elaborazioni', 'regione'), description: 'Prepara un prospetto PDF filtrato per periodo e unità produttive.'},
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
    {location.tab === 'Stampe' && <EmergencyContacts/>}
    {notice && <p className="text-sm text-amber-900">{notice}</p>}
    <ul className="divide-y divide-gray-200">{links.map(link =>
      <li key={link.href} className="py-3">
        {link.href.startsWith('/api/export/') ?
          <a className="font-semibold text-teal-800 underline" href={link.href}>{link.label}</a> :
          <Link className="font-semibold text-teal-800 underline" href={link.href}>{link.label}</Link>}
        <p className="mt-1 text-sm text-gray-600">{link.description}</p>
      </li>
    )}</ul>
  </section>
}
