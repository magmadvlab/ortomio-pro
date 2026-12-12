'use client'

import { useState } from 'react'
import { motion, staggerParent, staggerItem } from '../motion'
import SectionHeader from '../SectionHeader'

const MORNING_OUTPUTS = [
  { label: 'Quadro del giorno', text: 'Nell’agenda di Oggi trovi insieme i lavori in programma e i terreni da visitare.' },
  { label: 'Priorità di intervento', text: 'Il Centro operativo mette in evidenza i terreni che meritano un controllo per primi.' },
  { label: 'Irrigazione · Beta', text: 'Il timer ti ricorda quando tornare al filare. Sei intervenuto prima? Confermi solo i minuti effettivi.' },
  { label: 'Diario · Beta', text: 'Con una foto ricordi come stava la pianta prima del trattamento e puoi confrontarla al ritorno.' },
  { label: 'Storico e tracciabilità', text: 'Il consulente chiede i lavori di maggio? Nel Quaderno trovi quelli del terreno e della campagna che ti interessano.' },
  { label: 'Memoria agronomica', text: 'Quanta acqua hai usato alla fioritura? Confronta due stagioni nella stessa fase di crescita per pianificare i prossimi turni.' },
] as const

export default function DecisionScenario() {
  const [minutes, setMinutes] = useState(24)
  return (
    <section id="come-funziona" className="relative isolate overflow-hidden bg-ortomio-green-900 px-6 py-20 text-white sm:py-28">
      <div className="ortomio-grid-bg absolute inset-0" aria-hidden="true" />

      <div className="relative mx-auto max-w-6xl">
        <SectionHeader index="02" label="daily-output" dark />
        <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16">
          <h2 className="font-display text-4xl font-extrabold leading-tight sm:text-5xl">
            Hai scelto da dove partire. OrtoMio viene in campo con te.
          </h2>
          <p className="max-w-2xl text-lg leading-relaxed text-ortomio-green-100">
            In serra confermi che serve acqua. Avvii il timer, annoti quanto hai irrigato e fotografi le piantine. Al prossimo giro ritrovi tutto sullo stesso filare.
          </p>
        </div>

        <motion.ol
          variants={staggerParent(0.1)}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="mt-14 grid gap-px overflow-hidden rounded-lg border border-white/15 bg-white/15 md:grid-cols-2 lg:grid-cols-3"
        >
          {MORNING_OUTPUTS.map(({ label, text }, index) => (
            <motion.li
              key={label}
              variants={staggerItem(14)}
              className="bg-ortomio-green-900 p-6 lg:p-5"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-bold text-ortomio-harvest">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="font-display text-lg font-bold text-white">{label}</h3>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-ortomio-green-100">{text}</p>
            </motion.li>
          ))}
        </motion.ol>

          <div className="mx-auto mt-8 max-w-lg rounded-xl border border-white/25 p-5 sm:p-7">
            <p className="text-sm text-ortomio-harvest">Irrigazione in beta · Esempio</p>
            <h2 className="mt-2 font-display text-2xl font-bold">Pomodori · Filare 3</h2>
            <p className="mt-2 text-sm leading-relaxed">Avevi previsto 30 minuti. Hai chiuso l’acqua prima? Sposta il cursore e scopri quanti litri hai usato a 40 L/h.</p>
            <label className="mt-5 block">
              <span className="flex items-center justify-between gap-2">
                Minuti di irrigazione
                <strong className="tabular-nums">{minutes} min</strong>
              </span>
              <input type="range" min="0" max="60" step="3" value={minutes}
                onChange={event => setMinutes(Number(event.target.value))}
                aria-label="Durata in minuti" className="h-11 w-full cursor-pointer accent-ortomio-harvest" />
            </label>
            <div className="flex items-center justify-between border-t border-white/25 pt-3">
              Acqua stimata
              <output className="text-3xl font-bold tabular-nums text-ortomio-harvest">{minutes * 40 / 60} L</output>
            </div>
          </div>
        <p className="mt-6 text-center font-mono text-xs text-ortomio-green-400">
          Il timer è un promemoria. La registrazione richiede la tua conferma.
        </p>
      </div>
    </section>
  )
}
