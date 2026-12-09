import type { FarmIdentity } from '../services/farmIdentity'

export const productionSectors = ['Frutticolo', 'Orticolo', 'Cerealicolo', 'Viticolo', 'Floricolo', 'Zootecnico'] as const
export const certificationBodySuggestions = ['ICEA','CCPB','Bioagricert','SUOLO E SALUTE','BIOS','QCertificazioni'] as const

export const farmWebFields = {
  website: 'Sito web', facebook: 'Facebook', twitter: 'X / Twitter', youtube: 'YouTube', google_plus: 'Google+ (archivio)',
} as const

export interface FarmProfileDetails {
  notebook_identity?: FarmIdentity
  organic_operator_code?: string
  certification_body?: string
  production_sectors?: string[]
  logo_png?: string
  company_history?: string
  notes?: string
  website?: string
  facebook?: string
  twitter?: string
  youtube?: string
  google_plus?: string
}
export interface FarmProfileInput extends FarmProfileDetails {
  id?: string
  cuaa: string
  legal_name: string
  vat_number: string
  address: string
  municipality: string
  province: string
  istat_code: string
}
export type FarmProfile = FarmProfileInput & { id: string }

export interface FarmParcelInput {
  id?: string
  farm_id: string
  garden_id: string
  name: string
  pcg_reference: string
  cadastral_municipality: string
  belfiore_code?: string
  census_section?: string
  sheet: string
  parcel: string
  subparcel: string
  area_ha: number
  source: 'manual' | 'import'
  field_row_id: string | null
  zone_id: string | null
}
export type FarmParcel = FarmParcelInput & { id: string }
export type ImportedParcel = Omit<FarmParcelInput, 'id' | 'garden_id' | 'farm_id'>

export interface FarmRegistryStorage {
  getFarmProfiles(): Promise<FarmProfile[]>
  upsertFarmProfile(profile: FarmProfileInput): Promise<FarmProfile>
  getFarmParcels(gardenId: string): Promise<FarmParcel[]>
  upsertFarmParcel(parcel: FarmParcelInput): Promise<FarmParcel>
  importFarmParcels(parcels: FarmParcelInput[]): Promise<void>
}
