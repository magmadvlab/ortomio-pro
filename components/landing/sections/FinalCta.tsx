'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowDownRight } from 'lucide-react'
import PilotRequestForm from '../PilotRequestForm'

export default function FinalCta() {
  const [showForm, setShowForm] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const returnFocusAfterClose = useRef(false)

  useEffect(() => {
    if (!showForm && returnFocusAfterClose.current) {
      triggerRef.current?.focus()
      returnFocusAfterClose.current = false
    }
  }, [showForm])

  const closeForm = () => {
    returnFocusAfterClose.current = true
    setShowForm(false)
  }

  return (
    <section id="prova-guidata" className="relative overflow-hidden bg-ortomio-harvest px-6 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-10 lg:grid-cols-[1fr_0.75fr] lg:items-end">
          <div>
            <h2 className="mt-5 font-display text-4xl font-extrabold leading-tight text-ortomio-green-900 sm:text-6xl">
              Da quale campo partiresti domani?
            </h2>
          </div>
          <div>
            <p className="text-lg leading-relaxed text-ortomio-green-900">
              Porta una decisione che devi prendere in questi giorni. Vediamo insieme quale intervento suggerisce OrtoMio, su quali dati si basa e cosa cambierebbe se aspettassi.
            </p>
            {!showForm && (
              <button
                ref={triggerRef}
                type="button"
                onClick={() => setShowForm(true)}
                className="mt-8 inline-flex min-h-12 items-center gap-3 bg-ortomio-green-900 px-6 py-3 font-bold text-white transition hover:bg-ortomio-green-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ortomio-green-900 focus-visible:ring-offset-2 focus-visible:ring-offset-ortomio-harvest"
              >
                Richiedi la prova guidata
                <ArrowDownRight className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <ol className="mt-10 grid gap-6 border-t border-ortomio-green-900/15 pt-8 sm:grid-cols-3">
          {[
            'Ci racconti cosa coltivi e su quanti ettari.',
            'Scegliamo insieme un lavoro che fai spesso.',
            'Lo seguiamo in OrtoMio fino alla registrazione.',
          ].map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="font-mono text-sm font-bold text-ortomio-green-900">{String(i + 1).padStart(2, '0')}</span>
              <span className="text-sm leading-relaxed text-ortomio-green-900">{step}</span>
            </li>
          ))}
        </ol>

        {showForm && <PilotRequestForm onClose={closeForm} />}
        <p className="mt-5 max-w-3xl text-sm leading-relaxed text-ortomio-green-900">
          Dopo la richiesta ti ricontattiamo per concordare la prova.
        </p>
      </div>
    </section>
  )
}
