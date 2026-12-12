'use client'

const SIGNAL_KEYS = [
  'Vigore della vegetazione', 'Meteo locale', 'Previsioni meteo', 'Bagnatura fogliare',
  'Punto di rugiada', 'Pioggia', 'Umidità del suolo', 'Temperatura della chioma',
  'Portata irrigua', 'Pressione di linea', 'Salinità dell’acqua', 'Fase di crescita',
  'Qualità del raccolto', 'Registro delle operazioni',
] as const

function TapeContent({ hidden }: { hidden?: boolean }) {
  return (
    <div className="flex shrink-0 items-center" aria-hidden={hidden}>
      {SIGNAL_KEYS.map((key) => (
        <span
          key={key}
          className="flex items-center gap-2 whitespace-nowrap px-4 font-mono text-[11px] text-ortomio-green-700"
        >
          <span className="h-1 w-1 rounded-full bg-ortomio-green-500" />
          {key}
        </span>
      ))}
    </div>
  )
}

export default function SignalTape() {
  return (
    <aside
      aria-label="Esempi di dati utilizzabili"
      className="overflow-hidden border-b border-ortomio-earth/30 bg-ortomio-green-50 py-2.5"
    >
      <div className="ortomio-tape">
        <TapeContent />
        <TapeContent hidden />
      </div>
    </aside>
  )
}
