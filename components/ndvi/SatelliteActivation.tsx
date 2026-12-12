'use client'

import Link from 'next/link'
import { useCapabilities } from '@/components/capabilities/CapabilityProvider'

export default function SatelliteActivation({ settings = false, onNavigate }: {
  settings?: boolean
  onNavigate?: () => void
}) {
  const { access, loading } = useCapabilities()
  if (loading) return <p role="status">Controllo accesso satellitare…</p>
  const admin = access.role === 'admin'
  if (!settings && access.providers.sentinel) return (
    <p className="text-sm text-gray-700">Per usare le immagini Sentinel-2 seleziona un terreno con confini definiti e controlla la data e la qualità dell’ultima osservazione NDVI.</p>
  )
  return <section className="mt-3 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
    <h3 className="font-semibold">Come attivare i dati satellitari NDVI</h3>
    <p>Serve un account Copernicus Data Space con accesso a Sentinel Hub. L’amministratore lo configura per OrtoMio.</p>
    {!admin ? <>
      <p>Non devi creare un account personale. Invia questa richiesta a chi gestisce OrtoMio per la tua azienda.</p>
      <blockquote className="border-l-2 border-amber-500 pl-3">Puoi attivare Sentinel Hub in Configurazione satellite e verificare la connessione per il mio terreno?</blockquote>
      <p>Indica il nome del terreno. Dopo la conferma, ricarica OrtoMio, cerca NDVI nel menu e seleziona il terreno. Se manca una lettura, verifica i confini e la data delle immagini con l’amministratore.</p>
    </> : !settings ? <Link className="inline-block font-medium underline" href="/app/satellite-config" onClick={onNavigate}>Apri Configurazione satellite e segui la procedura</Link> :
      <ol className="list-decimal space-y-2 pl-5">
        <li><a className="underline" href="https://dataspace.copernicus.eu/" target="_blank" rel="noopener noreferrer">Accedi a Copernicus o registrati</a> con l’account autorizzato per il servizio.</li>
        <li>Apri la <a className="underline" href="https://shapps.dataspace.copernicus.eu/dashboard/" target="_blank" rel="noopener noreferrer">dashboard Sentinel Hub</a>. In <strong>User Settings → OAuth clients</strong> scegli <strong>Create</strong>. Crea un client per il server e conserva ID e segreto in un archivio protetto.</li>
        <li>Chi gestisce il server deve impostare <code>SH_CLIENT_ID</code> e <code>SH_CLIENT_SECRET</code> nei segreti di OrtoMio e applicare la configurazione. Non inviare il segreto in chat o per email.</li>
        <li>Premi <strong>Aggiorna stato</strong>. Quando entrambi i campi risultano configurati, premi <strong>Verifica connessione</strong>. Se le credenziali vengono rifiutate, controlla il client e la sua scadenza.</li>
        <li>Attendi la conferma con data e ora. Ricarica OrtoMio e apri NDVI. Seleziona un terreno con confini definiti e controlla la data e la qualità della prima osservazione.</li>
      </ol>}
  </section>
}
