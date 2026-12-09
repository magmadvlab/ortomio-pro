import { z } from 'zod'

export const identityGroups = [
  { title: 'Recapiti e sede legale', fields: [
    ['phone', 'Telefono', 'tel', true], ['fax', 'Fax', 'tel', false],
    ['email', 'E-mail aziendale', 'email', false], ['country', 'Nazione', 'text', true],
    ['postalCode', 'CAP della sede', 'text', true],
  ] },
  { title: 'Dati del titolare', fields: [
    ['lastName', 'Cognome', 'text', true], ['firstName', 'Nome', 'text', true],
    ['ownerEmail', 'E-mail del titolare', 'email', true], ['birthDate', 'Data di nascita', 'date', false],
    ['birthTown', 'Comune di nascita', 'text', false], ['birthPostalCode', 'CAP di nascita', 'text', false],
    ['birthProvince', 'Provincia di nascita', 'text', false], ['birthCountry', 'Stato di nascita', 'text', false],
  ] },
  { title: 'Residenza del titolare', fields: [
    ['homeAddress', 'Indirizzo e numero civico', 'text', false], ['homeTown', 'Comune di residenza', 'text', false],
    ['homePostalCode', 'CAP di residenza', 'text', false], ['homeProvince', 'Provincia di residenza', 'text', false],
  ] },
] as const

const required = z.string().trim().min(1).max(200)
const optional = z.string().trim().max(200)
const identitySchema = z.object({
  phone: z.string().regex(/^\d{1,32}$/), fax: z.string().regex(/^\d{0,32}$/),
  email: z.union([z.literal(''), z.email()]), country: required, postalCode: required,
  lastName: required, firstName: required, ownerEmail: z.email(),
  birthDate: z.union([z.literal(''), z.iso.date()]),
  birthTown: optional, birthPostalCode: optional, birthProvince: optional, birthCountry: optional,
  homeAddress: optional, homeTown: optional, homePostalCode: optional, homeProvince: optional,
  latitude: z.number().min(-90).max(90).nullable(), longitude: z.number().min(-180).max(180).nullable(),
  photo: z.string().max(750000).regex(/^(?:|data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+)$/),
  ownerNotes: z.string().trim().max(8000),
}).refine(value => (value.latitude === null) === (value.longitude === null))

export type FarmIdentity = z.infer<typeof identitySchema>

export function validateFarmIdentity(value: unknown): FarmIdentity {
  const result = identitySchema.safeParse(value)
  if (!result.success) throw Error('Verifica recapiti, dati obbligatori, foto e coordinate della sede.')
  if (/^(italia|italy|it)$/i.test(result.data.country) && !/^\d{5}$/.test(result.data.postalCode)) {
    throw Error('Il CAP italiano deve avere cinque cifre.')
  }
  return result.data
}
