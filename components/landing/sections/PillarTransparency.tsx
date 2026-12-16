'use client'

import { useState } from 'react'
import SectionHeader from '../SectionHeader'

const TABS = ['Cosa propone', 'Su cosa si basa', 'Perché viene prima', 'Alternative'] as const
type Tab = (typeof TABS)[number]

const CALC_ROWS: Array<[string, string]> = [
  ['Punteggio di partenza', '62'],
  ['+ Qualità delle informazioni disponibili', '+9'],
  ['+ Conseguenze del ritardo', '+6'],
  ['+ Momento della stagione', '+8'],
  ['+ Costi dell’intervento', '+4'],
]

const TAB_CONTENT: Record<Tab, React.ReactNode> = {
  'Cosa propone': (
    <p className="text-sm text-gray-700">
      Controlla l’umidità vicino alle radici prima del prossimo turno. Se il terreno è ancora umido, puoi rivalutare la durata dell’irrigazione.
    </p>
  ),
  'Su cosa si basa': (
    <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
      <li>Rilievi di campo e stato della coltura.</li>
      <li>Sensori di suolo collegati.</li>
      <li>Previsioni meteo di zona.</li>
      <li>Storico aggiornato di trattamenti e irrigazioni.</li>
    </ul>
  ),
  'Perché viene prima': null, // rendered by the illustrative calculation below
  Alternative: (
    <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
      <li><strong>Irrigare subito.</strong> Rischi di usare acqua che le radici hanno ancora a disposizione.</li>
      <li><strong>Aspettare domani.</strong> Se la pioggia tarda, il terreno potrebbe asciugarsi troppo.</li>
      <li><strong>Controllare oggi.</strong> Una verifica sul filare ti aiuta a scegliere se avviare il turno e per quanto tempo.</li>
    </ul>
  ),
}

export default function PillarTransparency() {
  const [activeTab, setActiveTab] = useState<Tab>('Cosa propone')

  const onKeyDown = (e: React.KeyboardEvent) => {
    const idx = TABS.indexOf(activeTab)
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      const next = TABS[(idx + 1) % TABS.length]
      setActiveTab(next)
      document.getElementById(`transparency-tab-${TABS.indexOf(next)}`)?.focus()
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      const prev = TABS[(idx - 1 + TABS.length) % TABS.length]
      setActiveTab(prev)
      document.getElementById(`transparency-tab-${TABS.indexOf(prev)}`)?.focus()
    }
  }

  return (
    <section className="border-b border-ortomio-earth-200 px-6 py-14">
      <div className="mx-auto max-w-6xl">
        <SectionHeader index="03" label="proposal" />
        <h2 className="mb-4 font-display text-2xl font-extrabold text-ortomio-green-900 sm:text-3xl">
          Irrigare oggi o aspettare domani?
        </h2>
        <p className="mb-6 max-w-2xl text-gray-700">
          In questo esempio il terreno si sta asciugando. Guarda perché OrtoMio suggerisce di controllare il filare oggi e quali alternative ha considerato.
        </p>

        <div
          role="tablist"
          aria-label="Dettaglio del consiglio"
          onKeyDown={onKeyDown}
          className="mb-2 flex flex-nowrap gap-1 overflow-x-auto border-b border-ortomio-earth-200 text-sm"
        >
          {TABS.map((tab, i) => (
            <button
              key={tab}
              id={`transparency-tab-${i}`}
              type="button"
              role="tab"
              aria-selected={tab === activeTab}
              aria-controls={`transparency-panel-${i}`}
              tabIndex={tab === activeTab ? 0 : -1}
              onClick={() => setActiveTab(tab)}
              className={
                tab === activeTab
                  ? 'shrink-0 whitespace-nowrap border-b-2 border-ortomio-green-600 px-3 py-2.5 font-bold text-ortomio-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ortomio-green-700'
                  : 'shrink-0 whitespace-nowrap px-3 py-2.5 text-gray-600 hover:text-ortomio-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ortomio-green-700'
              }
            >
              {tab}
            </button>
          ))}
        </div>

        {TABS.map((tab, i) => (
          <div
            key={tab}
            id={`transparency-panel-${i}`}
            role="tabpanel"
            aria-labelledby={`transparency-tab-${i}`}
            hidden={tab !== activeTab}
            className={tab === 'Perché viene prima'
              ? 'mb-6 rounded-md border border-ortomio-earth-200 bg-ortomio-green-50 p-5'
              : 'mb-6'}
          >
            {tab === 'Perché viene prima' ? (
              <>
                <p className="mb-3 text-sm text-gray-600">
                  Esempio di calcolo della priorità.
                </p>
                {CALC_ROWS.map(([label, value]) => (
                  <div key={label} className="flex justify-between border-b border-dashed border-ortomio-earth-200 py-1.5 font-mono text-sm">
                    <span className="text-gray-700">{label}</span>
                    <span className="font-bold text-ortomio-green-700">{value}</span>
                  </div>
                ))}
                <div className="flex justify-between border-b border-dashed border-ortomio-earth-200 py-1.5 font-mono text-sm">
                  <span className="text-gray-700">Parziale</span>
                  <span className="font-bold text-ortomio-green-700">89</span>
                </div>
                <div className="flex justify-between border-b border-dashed border-ortomio-earth-200 py-1.5 font-mono text-sm">
                  <span className="text-gray-700">Convenienza economica: conviene agire ora</span>
                  <span className="text-gray-600">soglia ≥75</span>
                </div>
                <div className="mt-2 flex justify-between border-t border-ortomio-green-900 pt-2 font-mono text-base font-bold text-ortomio-green-900">
                  <span>Priorità finale</span>
                  <span>89/100</span>
                </div>
                <div className="mt-1 flex justify-between font-mono text-sm">
                  <span className="text-gray-700">Affidabilità del dato</span>
                  <span className="font-bold">84%</span>
                </div>
              </>
            ) : TAB_CONTENT[tab]}
          </div>
        ))}
      </div>
    </section>
  )
}
