'use client'

import { motion, Reveal, staggerParent, staggerItem } from '../motion'
import { landingContent } from '../content'
import SectionHeader from '../SectionHeader'

const PREDICTION_PROOFS = [
  [
    'Modello e validità',
    'Anche con modelli aggiornati, controlla la scadenza della stima e la disponibilità di misure recenti.',
  ],
  [
    'Origine del dato sempre dichiarata',
    'Verifica se il dato è misurato sul campo, stimato o misto.',
  ],
  [
    'Dati mancanti subito in evidenza',
    'Quando non ci sono abbastanza informazioni per una stima affidabile, OrtoMio lo dichiara apertamente e ti indica quali sensori o rilevamenti servono per sbloccare la previsione.',
  ],
] as const

export default function PrecisionEvidence() {
  return (
    <section className="border-b border-ortomio-earth/30 bg-ortomio-earth-100 px-6 py-16 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <SectionHeader index="04" label="predictions" />
        <Reveal className="max-w-3xl">
          <h2 className="font-display text-4xl font-extrabold leading-tight text-ortomio-green-900 sm:text-5xl">
            Quanto puoi fidarti di una previsione?
          </h2>
          <p className="mt-6 text-lg leading-relaxed text-gray-700">
            Una lettura di stamattina e una stima di ieri hanno un peso diverso. OrtoMio ti aiuta a distinguerle prima che tu cambi programma.
          </p>
          <p className="mt-4 text-sm text-gray-700">Le previsioni sono sperimentali. {landingContent.sources}</p>
        </Reveal>

        <motion.div
          variants={staggerParent(0.1)}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="mt-14 grid gap-px overflow-hidden rounded-lg border border-ortomio-earth/30 bg-ortomio-earth/30 md:grid-cols-3"
        >
          {PREDICTION_PROOFS.map(([title, text], index) => (
            <motion.article key={title} variants={staggerItem()} className="bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-ortomio-green-700">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="h-1.5 w-1.5 rounded-[2px] bg-ortomio-green-500" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-display text-xl font-bold text-ortomio-green-900">
                {title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-gray-700">{text}</p>
            </motion.article>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
