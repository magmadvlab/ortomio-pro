'use client'

import { useState } from 'react'

const steps = [
  {
    label: 'Registra',
    title: 'Dal lavoro alla registrazione',
    text: 'Quando hai finito, conferma il trattamento con i dati effettivi. Lo ritrovi nel Quaderno insieme alle altre operazioni della campagna.',
    rows: [['12 maggio', 'Trapianto'], ['18 maggio', 'Irrigazione'], ['24 maggio', 'Trattamento']],
  },
  {
    label: 'Controlla',
    title: 'Prima di chiudere il registro',
    text: 'Controlla le quantità, le giacenze dei lotti e i dati mancanti prima della raccolta. Se correggi un trattamento, nello storico restano il dato precedente e il motivo della rettifica.',
    rows: [['Posizione', 'Filare 3'], ['Lotto utilizzato', 'L-024'], ['Superficie trattata', 'Da verificare']],
  },
  {
    label: 'Spedisci',
    title: 'Dal raccolto al documento di trasporto',
    text: 'Seleziona il lotto e indica quantità e destinazione. Dal DDT puoi risalire alla raccolta di origine. Se spedisci solo una parte, il resto rimane disponibile.',
    rows: [['Raccolta di origine', '120 kg'], ['In uscita', '80 kg'], ['Disponibili', '40 kg']],
  },
  {
    label: 'Esporta',
    title: 'Un file da condividere',
    text: 'Scegli il Quaderno completo o il solo registro fitosanitario. Per un committente puoi selezionare i trattamenti e creare un link a scadenza.',
    rows: [['Periodo', 'Gennaio – dicembre'], ['Appezzamenti', 'Tutti'], ['Formati', 'CSV, PDF, JSON']],
  },
] as const

export default function CampaignNotebook() {
  const [selected, setSelected] = useState(0)
  const step = steps[selected]

  return (
    <section id="quaderno-di-campagna" aria-labelledby="quaderno-title"
      className="scroll-mt-20 rounded-xl bg-ortomio-green-900 px-4 py-7 text-white sm:p-10 lg:p-12">
      <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
        <div>
          <p className="mb-4 font-mono text-xs font-bold uppercase tracking-widest text-ortomio-green-100">
            Dalla raccolta alla consegna
          </p>
          <h2 id="quaderno-title" className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            Quaderno di campagna digitale
          </h2>
          <p className="mt-5 leading-relaxed text-ortomio-green-50">
            Un cliente ti chiede da dove arrivano i pomodori consegnati ieri. Dal documento di trasporto (DDT) risali alla raccolta e ritrovi i lavori fatti su quel terreno.
          </p>
          <p className="mt-4 leading-relaxed text-ortomio-green-50">
            Quando il consulente ti chiede il registro dei trattamenti, puoi scegliere la campagna e condividerlo in CSV, PDF o JSON.
          </p>
          <p className="mt-6 border-l-2 border-ortomio-harvest pl-4 text-sm leading-relaxed text-ortomio-green-100">
            Concorda il formato con il tuo CAA. Il download non invia dati al SIAN o ad AGEA.
          </p>
        </div>

        <div className="min-w-0 rounded-lg bg-ortomio-paper p-4 text-ortomio-green-900 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold">Orto Nord · Pomodoro</span>
            <span className="font-mono text-xs uppercase tracking-wider text-ortomio-green-700">Esempio</span>
          </div>
          <div role="group" aria-label="Passaggi di esempio del Quaderno"
            className="grid grid-cols-2 gap-1 sm:grid-cols-4 rounded-lg border border-ortomio-earth-200 bg-white p-1">
            {steps.map(({ label }, index) => (
              <button key={label} type="button" aria-pressed={selected === index} aria-controls="quaderno-esempio"
                onClick={() => setSelected(index)}
                className="min-h-11 rounded-md text-xs font-semibold hover:bg-ortomio-green-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ortomio-green-900 aria-pressed:bg-ortomio-green-900 aria-pressed:text-white sm:text-sm">
                {label}
              </button>
            ))}
          </div>
          <div id="quaderno-esempio" aria-live="polite" aria-atomic="true">
            <h3 className="mt-6 font-display text-xl font-bold">{step.title}</h3>
            <p className="mt-2 text-sm leading-6 text-gray-700 sm:min-h-24">{step.text}</p>
            <dl className="mt-5 divide-y divide-ortomio-earth-200 border-y border-ortomio-earth-200 text-sm">
              {step.rows.map(([label, value]) => (
                <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3">
                  <dt className="text-gray-700">{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  )
}
