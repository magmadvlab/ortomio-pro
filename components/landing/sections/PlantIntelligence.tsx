'use client'

import Image from 'next/image'
import { motion, Reveal, staggerParent, staggerItem } from '../motion'
import SectionHeader from '../SectionHeader'

const PLANT_AI = [
  [
    'Archivio fotografico',
    'Conserva le foto nel diario della pianta. Le ipotesi dell’analisi visiva vanno verificate in campo.',
  ],
  [
    'Avvisi da approfondire',
    'Confronta gli avvisi con le condizioni meteo e le osservazioni raccolte durante il sopralluogo.',
  ],
  [
    'Carta d’identità della singola pianta',
    'Codice, filare e posizione esatta: potature, trattamenti localizzati e rese restano legati a quel singolo individuo. Tracciabilità totale dalla semina alla raccolta.',
  ],
] as const

export default function PlantIntelligence() {
  return (
    <section id="foto-ai" aria-labelledby="foto-ai-title" className="scroll-mt-16 border-b border-ortomio-earth/30 bg-white px-6 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <SectionHeader index="05" label="plant-intel" />
        <div className="grid items-center gap-8 rounded-2xl bg-ortomio-paper py-8 md:grid-cols-2 md:px-8 lg:gap-16 lg:px-16">
          <Reveal className="px-5 md:px-0">
            <h2 id="foto-ai-title" className="font-display text-4xl font-extrabold leading-tight text-ortomio-green-900 sm:text-5xl">
              Hai un dubbio in campo? Mostralo all’AI.
            </h2>
            <p className="mt-6 text-lg leading-relaxed text-gray-700">
              Scatta una foto o allegala dal telefono. Poi scrivi la tua domanda nella stessa chat, come faresti con un messaggio.
            </p>
            <p className="mt-4 text-lg leading-relaxed text-gray-700">
              In questa serra di pomodori, da dove cominceresti? Abbiamo inviato una panoramica dei filari e chiesto all’assistente quali dettagli fotografare da vicino.
            </p>
            <details className="mt-6 border-y border-ortomio-earth/30">
              <summary className="cursor-pointer py-4 font-semibold text-ortomio-green-800">Leggi la domanda e i controlli suggeriti</summary>
              <blockquote className="pb-4 leading-relaxed text-gray-700">
                «Osserva questa serra di pomodori. Quali segni sono visibili e quali dettagli dovrei fotografare più da vicino per valutare la salute delle piante?»
              </blockquote>
              <p className="pb-4 leading-relaxed text-gray-700">L’AI ha suggerito di fotografare le foglie su entrambi i lati, confrontare i grappoli a diversi stadi di sviluppo, documentare macchie o ingiallimenti e controllare l’umidità del terreno.</p>
            </details>
            <p className="mt-5 text-sm leading-relaxed text-gray-600">
              I suggerimenti dipendono dalla foto e dal modello AI che scegli. Verificali sul campo prima di intervenire.
            </p>
          </Reveal>
          <figure className="mx-auto w-full max-w-sm">
            <a href="/landing/assistente-serra.png" target="_blank" rel="noopener" className="block cursor-zoom-in rounded-xl shadow-xl" aria-label="Apri la chat della serra a piena risoluzione in una nuova scheda">
              <Image src="/landing/assistente-serra.png" width={768} height={1630} unoptimized
                alt="Chat dell’assistente AI OrtoMio con la foto della serra, la domanda, un estratto della risposta e i pulsanti Allega foto e Scatta"
                className="h-auto w-full rounded-xl" />
            </a>
            <figcaption className="mt-5 px-4 text-center text-xs leading-relaxed text-gray-600">
              Chat ricostruita nella versione in sviluppo con la foto, la domanda e un estratto della risposta del 12 dicembre 2026.
            </figcaption>
          </figure>
        </div>

        <motion.div
          variants={staggerParent(0.1)}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="mt-14 grid gap-px overflow-hidden rounded-lg border border-ortomio-earth/30 bg-ortomio-earth/30 md:grid-cols-3"
        >
          {PLANT_AI.map(([title, text], index) => (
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
