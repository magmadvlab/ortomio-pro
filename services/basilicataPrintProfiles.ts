export const basilicataPrintProfiles = {
  'basilicata-misura-10': {
    label: 'Misura 10 – Produzione integrata (Basilicata)',
    title: 'Misura 10.1.1 - Produzione integrata - Basilicata',
  },
  'basilicata-sra01': {
    label: 'SRA01 – Produzione integrata (Basilicata)',
    title: 'SRA01 - ACA01 - Produzione integrata - Basilicata',
  },
} as const

export type BasilicataPrintProfile = keyof typeof basilicataPrintProfiles

export function isBasilicataPrintProfile(value: string | null): value is BasilicataPrintProfile {
  return value !== null && Object.hasOwn(basilicataPrintProfiles,value)
}
