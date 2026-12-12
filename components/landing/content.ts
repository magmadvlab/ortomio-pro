export type SpecialistCrop = {
  id: 'orticole' | 'vigneto' | 'oliveto' | 'frutteto' | 'vivaio'
  label: string
  proof: string
  detail: string
}

export const landingContent = {
  eyebrow: 'L’orchestratore agronomico per la tua azienda',
  title: 'OrtoMio. L’intelligenza agronomica che gioca d’anticipo.',
  summary:
    'OrtoMio ti segnala dove intervenire prima che un problema diventi un’urgenza. Così puoi risparmiare ore di lavoro, evitare spese inutili e migliorare il tuo raccolto.',
  sources: 'Sensori e dati satellitari richiedono integrazioni configurate.',
  finalCta: 'Prova OrtoMio sul tuo campo',
} as const

export const specialistCrops: SpecialistCrop[] = [
  {
    id: 'orticole',
    label: 'Orticole e seminativi',
    proof: 'Cosa seminare dopo la raccolta?',
    detail: 'Ritrovi cosa è cresciuto su ogni filare e quali colture è meglio evitare nella rotazione successiva.',
  },
  {
    id: 'vigneto',
    label: 'Vigneto',
    proof: 'Ritrova il ceppo che avevi segnato',
    detail: 'Varietà, vigore e osservazioni seguono ogni vite. Alla potatura successiva sai dove tornare e cosa controllare.',
  },
  {
    id: 'oliveto',
    label: 'Oliveto',
    proof: 'Quando conviene raccogliere?',
    detail: 'Confronti le letture di maturazione nel tempo e tieni d’occhio le catture nelle trappole per la mosca olearia.',
  },
  {
    id: 'frutteto',
    label: 'Frutteto',
    proof: 'Quali alberi hanno reso di più?',
    detail: 'Accanto alla resa di ogni albero ritrovi potature, diradamenti e trattamenti. Hai un punto di partenza per la prossima stagione.',
  },
  {
    id: 'vivaio',
    label: 'Vivaio',
    proof: 'Dal seme al filare',
    detail: 'Dal lotto di semina alla posizione esatta nel terreno, segui la germinazione e il condizionamento al trapianto di ogni gruppo di piantine.',
  },
]
