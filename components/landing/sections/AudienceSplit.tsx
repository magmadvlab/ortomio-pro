import SectionHeader from '../SectionHeader'

export default function AudienceSplit() {
  return (
    <section className="border-b border-ortomio-earth-200 px-6 py-16">
      <div className="mx-auto max-w-6xl">
        <SectionHeader index="10" label="audience" />
        <h2 className="mb-8 font-display text-2xl font-extrabold text-ortomio-green-900 sm:text-3xl">
          Quando cambia chi segue il campo, la sua storia resta.
        </h2>
        <div className="grid overflow-hidden rounded-md border border-ortomio-earth-200 sm:grid-cols-2">
          <div className="border-b border-ortomio-earth-200 p-7 sm:border-b-0 sm:border-r">
            <h3 className="mb-1 text-sm font-bold text-ortomio-green-700">Aziende agricole · Una regia unica per tutta la squadra</h3>
            <p className="mb-4 font-display text-lg font-bold text-ortomio-green-900">
              Chi entra in turno sa da dove ripartire.
            </p>
            <p className="max-w-sm text-sm text-gray-700">
              Anche se ieri lavorava un collega, oggi ritrovi quali filari ha irrigato e quali interventi sono ancora in programma.
            </p>
          </div>
          <div className="bg-ortomio-green-50 p-7">
            <h3 className="mb-1 text-sm font-bold text-ortomio-green-700">Agronomi e consulenti · Valorizza ogni visita sul campo</h3>
            <p className="mb-4 font-display text-lg font-bold text-ortomio-green-900">
              Arrivi al sopralluogo con le domande giuste.
            </p>
            <p className="max-w-sm text-sm text-gray-700">
              Con il registro che ti invia l’azienda puoi ricostruire gli ultimi interventi e dedicare la visita a ciò che va verificato sul terreno.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
