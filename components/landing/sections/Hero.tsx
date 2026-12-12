'use client'

import { useState } from 'react'
import Image from 'next/image'
import { motion, useReducedMotion, EASE_OUT_EXPO } from '../motion'
import { landingContent } from '../content'

/** Parcelle che si accendono sul reticolo, come letture NDVI. */
const PLOTS = [
  { left: '18%', top: '22%', delay: '0.4s' },
  { left: '64%', top: '12%', delay: '2.1s' },
  { left: '38%', top: '58%', delay: '3.6s' },
  { left: '82%', top: '44%', delay: '5.2s' },
] as const

export default function Hero() {
  const [watered, setWatered] = useState(false)
  const reduced = useReducedMotion()

  const rise = (delay: number) => ({
    initial: reduced ? false : { opacity: 0, y: 28 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduced ? 0 : 0.8, delay: reduced ? 0 : delay, ease: EASE_OUT_EXPO },
  })

  const words = landingContent.title.split(' ')

  return (
    <section className="relative isolate overflow-hidden bg-ortomio-green-900 text-white">
      {/* Reticolo satellitare e parcelle in lettura */}
      <div className="ortomio-grid-bg absolute inset-0" aria-hidden="true">
        {PLOTS.map((plot) => (
          <span
            key={`${plot.left}-${plot.top}`}
            className="ortomio-plot"
            style={{ left: plot.left, top: plot.top, animationDelay: plot.delay }}
          />
        ))}
      </div>
      <div
        className="absolute inset-0 bg-gradient-to-t from-ortomio-green-900 via-ortomio-green-900/40 to-transparent"
        aria-hidden="true"
      />

      <div className="relative mx-auto grid min-h-[82vh] max-w-[96rem] lg:grid-cols-[1.08fr_0.92fr]">
        <div className="flex items-center px-6 py-12 sm:px-12 sm:py-16 lg:px-16 lg:py-20">
          <div className="max-w-4xl">
            <motion.p
              {...rise(0)}
              className="mb-6 text-xs font-bold text-ortomio-harvest"
            >
              {landingContent.eyebrow}
            </motion.p>

            {/* Titolo cinetico: le parole salgono da maschere di riga */}
            <h1 className="font-display text-[clamp(2rem,10vw,3rem)] font-extrabold leading-[0.98] sm:text-7xl lg:text-[4.1rem]">
              {words.map((word, i) => (
                <span key={`${word}-${i}`} className="inline-block overflow-hidden pb-[0.08em] align-bottom">
                  <motion.span
                    className="inline-block"
                    initial={reduced ? false : { y: '112%' }}
                    animate={{ y: 0 }}
                    transition={{ duration: reduced ? 0 : 0.9, delay: reduced ? 0 : 0.08 + i * 0.05, ease: EASE_OUT_EXPO }}
                  >
                    {word}
                    {i < words.length - 1 ? '\u00A0' : ''}
                  </motion.span>
                </span>
              ))}
            </h1>

            <motion.p
              {...rise(0.4)}
              className="mt-8 max-w-2xl text-lg leading-relaxed text-ortomio-green-100"
            >
              {landingContent.summary}
            </motion.p>
            <motion.a
              {...rise(0.48)}
              href="#prova-guidata"
              className="mt-6 inline-flex min-h-12 items-center bg-ortomio-harvest px-6 py-3 font-bold text-ortomio-green-900 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ortomio-harvest focus-visible:ring-offset-2 focus-visible:ring-offset-ortomio-green-900"
            >
              {landingContent.finalCta}
            </motion.a>
            <motion.p
              {...rise(0.52)}
              className="mt-3 text-sm text-ortomio-green-300"
            >
              Porta una decisione che devi prendere questa settimana.
            </motion.p>


            <a href="#come-funziona" className="mt-7 inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-4">
              Scopri come funziona ↓
            </a>
          </div>
        </div>

        {/* La foto come parcella monitorata: marcatori agli angoli */}
        <motion.figure
          initial={reduced ? false : { scale: 1.06, opacity: 0.6 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: reduced ? 0 : 2.4, ease: EASE_OUT_EXPO }}
          className="relative flex min-h-[32rem] items-end overflow-hidden px-6 pb-8 pt-28 sm:pb-12"
        >
          <Image src="/landing/production-greenhouse.webp" alt="Serra agricola professionale con filari di pomodori in produzione" fill priority sizes="100vw" className="object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-ortomio-green-900/50 via-transparent to-transparent" aria-hidden="true" />

          <div className="pointer-events-none absolute inset-5" aria-hidden="true">
            <span className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-ortomio-harvest/80" />
            <span className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-ortomio-harvest/80" />
            <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-ortomio-harvest/80" />
            <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-ortomio-harvest/80" />
          </div>
          <figcaption className="relative mx-auto w-full max-w-md rounded-xl bg-ortomio-green-900/95 p-5 shadow-xl sm:p-7">
            <p className="text-sm text-ortomio-harvest">L’orchestratore in azione · Esempio interattivo</p>
            <h2 id="serra-title" className="mt-3 font-display text-2xl font-bold">Hai già irrigato la serra?</h2>
            <div role="group" aria-labelledby="serra-title" className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-white/10 p-1">
              {['Non ancora', 'Sì, stamattina'].map((label, index) => (
                <button key={label} type="button" aria-pressed={watered === (index === 1)}
                  onClick={() => setWatered(index === 1)}
                  className="min-h-11 rounded-md px-2 text-sm font-bold focus-visible:outline-2 focus-visible:outline-white aria-pressed:bg-ortomio-harvest aria-pressed:text-ortomio-green-900">
                  {label}
                </button>
              ))}
            </div>
            <div aria-live="polite" aria-atomic="true" className="mt-5 min-h-36 border-t border-white/25 pt-4">
              <h3 className="font-bold text-ortomio-harvest">
                {watered ? 'Ora passa al frutteto' : 'Prima i pomodori in serra'}
              </h3>
              <p className="mt-2 leading-relaxed">
                {watered
                  ? 'Il turno in serra è registrato. Nel frutteto il sensore segnala che il terreno si sta asciugando. Conviene controllarlo prima del caldo.'
                  : 'Hai trapiantato ieri e tra poco farà caldo. Le piantine hanno ancora radici poco profonde. Controlla prima il terreno in serra, poi quello del frutteto.'}
              </p>
            </div>
          </figcaption>
        </motion.figure>
      </div>
    </section>
  )
}
