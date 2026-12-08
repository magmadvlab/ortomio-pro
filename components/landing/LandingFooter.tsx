import Link from 'next/link'

export default function LandingFooter() {
  return (
    <footer className="border-t border-white/10 bg-ortomio-green-900 px-6 py-10 text-ortomio-green-100">
      <div className="mx-auto grid max-w-6xl gap-8 text-sm sm:grid-cols-[1fr_auto] sm:items-end">
        <div><p className="font-display text-xl font-bold text-white">OrtoMio</p><p className="mt-2 max-w-md text-sm leading-relaxed">La piattaforma agronomica per aziende e consulenti che vogliono guidare le decisioni di campo con la certezza dei dati.</p></div>
        <nav aria-label="Link nel footer" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/#come-funziona" className="min-h-11 py-3 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ortomio-harvest">Come funziona</Link>
          <Link href="/#quaderno-di-campagna" className="min-h-11 py-3 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ortomio-harvest">Quaderno</Link>
          <Link href="/#colture" className="min-h-11 py-3 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ortomio-harvest">Colture</Link>
          <Link href="/privacy" className="min-h-11 py-3 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ortomio-harvest">Privacy</Link>
          <Link href="/terms" className="min-h-11 py-3 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ortomio-harvest">Termini</Link>
        </nav>
      </div>

      <div className="mx-auto mt-8 flex max-w-6xl flex-col gap-2 border-t border-white/10 px-6 pt-6 text-xs sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 OrtoMio — Tutti i diritti riservati.</p>
        <p>
          Realizzato da{' '}
          <a
            href="https://magmastudio.it"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-white underline-offset-4 transition hover:text-ortomio-green-300 hover:underline"
          >
            MAGMA Design &amp; Innovation
          </a>
        </p>
      </div>
    </footer>
  )
}
