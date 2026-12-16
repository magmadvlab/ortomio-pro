import SectionHeader from '../SectionHeader'

export default function PlanningMemory() {
  return (
    <section className="bg-white px-6 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl">
          <SectionHeader index="08" label="planning" />
          <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-3xl font-extrabold leading-tight text-ortomio-green-900 sm:text-5xl">Alla stessa fioritura, quanta acqua avevi usato?</h2>
          </div>
          <p className="self-end text-lg leading-relaxed text-gray-700">La fioritura può arrivare prima o dopo rispetto all’anno scorso. Se hai registrato le fasi di crescita, OrtoMio confronta due cicli conclusi della stessa coltura nella stessa fase.</p>
        </div>
        <div className="mt-12 grid border-y border-ortomio-earth/30 md:grid-cols-2 md:divide-x md:divide-ortomio-earth/30">
          <article className="py-8 md:pr-10"><span className="font-mono text-xs text-ortomio-green-700">01 · Esempio su un ettaro di pomodori</span><h3 className="mt-4 font-display text-2xl font-bold">30 m³ nella prima campagna</h3><p className="mt-3 leading-relaxed">Il totale considera i turni confermati per la coltura. L’acqua usata prima del trapianto resta nello storico del terreno.</p></article>
          <article className="py-8 md:pl-10"><span className="font-mono text-xs text-ortomio-green-700">02 · Stesso terreno, stessa fase</span><h3 className="mt-4 font-display text-2xl font-bold">20 m³ nella seconda campagna</h3><p className="mt-3 leading-relaxed">Ci sono 10 m³ di differenza. Puoi tornare alle note e ai raccolti delle due stagioni per capire cosa è cambiato prima di pianificare la prossima.</p></article>
        </div>

      </div>
    </section>
  )
}
