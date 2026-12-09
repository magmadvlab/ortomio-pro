import { validateFarmIdentity } from './farmIdentity'
import type { FarmProfileInput, FarmParcelInput, FarmRegistryStorage, ImportedParcel } from '../types/farmRegistry'
import { productionSectors, farmWebFields, type FarmProfileDetails } from '../types/farmRegistry'
import { isValidCuaa, isValidFiscalNumber, normalizeCuaa } from '../utils/cuaa'

export async function saveFarmProfile(storage: Pick<FarmRegistryStorage, 'upsertFarmProfile'>, input: FarmProfileInput) {
  const cuaa = normalizeCuaa(input.cuaa)
  if (!isValidCuaa(cuaa)) throw new Error('Verifica il codice fiscale indicato come CUAA.')
  if (!input.legal_name.trim()) throw new Error('Inserisci la denominazione aziendale.')
  if (input.vat_number.trim() && !isValidFiscalNumber(input.vat_number.trim())) throw new Error('Partita IVA non valida.')
  const province = input.province.trim().toUpperCase()
  if (province && !/^[A-Z]{2}$/.test(province)) throw new Error('Indica la sigla della provincia.')
  if (input.istat_code.trim() && !/^\d{6}$/.test(input.istat_code.trim())) throw new Error('Il codice ISTAT deve avere sei cifre.')
  const details: FarmProfileDetails = {}
  if (input.notebook_identity !== undefined) {
    if (![input.address, input.municipality, input.province].every(value => value.trim())) {
      throw new Error('Inserisci indirizzo, comune e provincia della sede.')
    }
    details.notebook_identity = validateFarmIdentity(input.notebook_identity)
  }
  for (const [key,limit] of [['organic_operator_code',80],['certification_body',200],['company_history',8000],['notes',8000]] as const) {
    if (input[key] === undefined) continue
    const text = input[key].trim()
    if (text.length > limit) throw new Error('Il testo supera il limite del campo.')
    details[key] = text
  }
  for (const key of Object.keys(farmWebFields) as (keyof typeof farmWebFields)[]) {
    if (input[key] === undefined) continue
    const value = input[key].trim()
    if (value) {
      let url: URL
      try { url = new URL(value) } catch { throw new Error('Verifica l’indirizzo per ' + farmWebFields[key] + '.') }
      if (!['https:', 'http:'].includes(url.protocol) || !/^https?:\/\//i.test(value) || /\s/.test(value) || value.length > 2048)
        throw new Error('Inserisci un indirizzo HTTP o HTTPS per ' + farmWebFields[key] + '.')
    }
    details[key] = value
  }
  if (input.production_sectors !== undefined) {
    if (input.production_sectors.some(value => !productionSectors.some(sector => sector === value))) throw new Error('Indirizzo produttivo sconosciuto.')
    details.production_sectors = [...new Set(input.production_sectors)]
  }
  if (input.logo_png !== undefined) {
    if (input.logo_png && (input.logo_png.length > 65536 || !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(input.logo_png)))
      throw new Error('Formato del logo non valido.')
    details.logo_png = input.logo_png
  }
  return storage.upsertFarmProfile({
    ...details, id: input.id, cuaa, legal_name: input.legal_name.trim(), province,
    vat_number: input.vat_number.trim(), address: input.address.trim(),
    municipality: input.municipality.trim(), istat_code: input.istat_code.trim(),
  })
}

function validateParcel(p: ImportedParcel) {
  if (!p.name.trim()) throw new Error('Indica il nome dell’appezzamento.')
  if (!Number.isFinite(p.area_ha) || p.area_ha <= 0 || p.area_ha > 99999999 || Number(p.area_ha.toFixed(6)) !== p.area_ha)
    throw new Error('Indica una superficie positiva in ettari con massimo sei decimali.')
  if (p.zone_id && p.field_row_id) throw new Error('Scegli una zona oppure un filare.')
  if (p.belfiore_code && !/^[A-Z][0-9]{3}$/.test(p.belfiore_code)) throw new Error('Codice Belfiore non valido. Usa una lettera seguita da tre cifre.')
  if (p.census_section && !/^[A-Z0-9]+$/.test(p.census_section)) throw new Error('Sezione censuaria non valida.')
  if ((p.sheet || p.parcel || p.subparcel) && !(p.sheet && p.parcel && p.cadastral_municipality))
    throw new Error('Completa comune catastale, foglio e particella.')
}

export async function saveFarmParcel(storage: Pick<FarmRegistryStorage, 'upsertFarmParcel'>, input: FarmParcelInput) {
  if (!input.farm_id || !input.garden_id) throw new Error('Seleziona azienda e orto.')
  const parcel = { ...input, name: input.name.trim(), pcg_reference: input.pcg_reference.trim(),
    belfiore_code: input.belfiore_code?.trim().toUpperCase(), census_section: input.census_section?.trim().toUpperCase(),
    cadastral_municipality: input.cadastral_municipality.trim(), sheet: input.sheet.trim(),
    parcel: input.parcel.trim(), subparcel: input.subparcel.trim() }
  validateParcel(parcel)
  return storage.upsertFarmParcel(parcel)
}

export function cadastralKey(p: ImportedParcel) {
  return JSON.stringify([p.cadastral_municipality, p.census_section ?? '', p.sheet, p.parcel, p.subparcel].map(v => v.trim().toUpperCase()))
}

function parcelKeys(p: ImportedParcel) {
  const keys = [cadastralKey(p)]
  if (p.belfiore_code) keys.push('code:' + cadastralKey({...p, cadastral_municipality: p.belfiore_code}))
  return keys
}

// Una riga per superficie. Supporta virgolette raddoppiate e separatori nei campi quotati.
function splitLine(line: string, separator: string) {
  const cells: string[] = []
  let value = '', quoted = false, closed = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c !== '"') value += c
      else if (line[i + 1] === '"') { value += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (c === separator) {
      cells.push(value.trim())
      value = ''
      closed = false
    } else if (c === '"' && !value && !closed) quoted = true
    else if (closed || c === '"') throw new Error('Virgolette non valide.')
    else value += c
  }
  if (quoted) throw new Error('Virgolette non chiuse.')
  return [...cells, value.trim()]
}

export function parseParcelCsv(text: string, municipality: string, existing: ImportedParcel[] = []) {
  const errors: { line: number; message: string }[] = []
  const rows: ImportedParcel[] = []
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)
  const separator = lines[0].includes(';') ? ';' : ','
  const seen = new Set(existing.flatMap(parcelKeys))
  let headers: string[]
  try {
    headers = splitLine(lines[0].toLowerCase(), separator)
    if (!['foglio', 'particella', 'superficie'].every(key => headers.includes(key)) || new Set(headers).size !== headers.length)
      throw new Error('Servono colonne distinte per foglio, particella e superficie.')
  } catch (e) { return { rows, errors: [{ line: 1, message: (e as Error).message }] } }
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue
    try {
      const cells = splitLine(lines[i], separator)
      if (cells.length !== headers.length) throw new Error('Numero di colonne errato.')
      const get = (key: string) => cells[headers.indexOf(key)] ?? ''
      if (!get('foglio') || !get('particella')) throw new Error('Mancano foglio o particella.')
      const area = get('superficie').replace(',', '.')
      const row: ImportedParcel = {
        source: 'import', field_row_id: null, zone_id: null, area_ha: /^\d+(\.\d+)?$/.test(area) ? Number(area) : NaN,
        name: get('nome') || 'Foglio ' + get('foglio') + ' · Particella ' + get('particella'),
        belfiore_code: get('codice_belfiore').toUpperCase(), census_section: get('sezione_censuaria').toUpperCase(),
        cadastral_municipality: get('comune') || municipality.trim(), sheet: get('foglio'),
        parcel: get('particella'), subparcel: get('subalterno'), pcg_reference: get('pcg'),
      }
      validateParcel(row)
      const keys = parcelKeys(row)
      if (keys.some(key=>seen.has(key))) throw new Error('Particella già presente.')
      keys.forEach(key=>seen.add(key))
      rows.push(row)
    } catch (e) { errors.push({ line: i + 1, message: (e as Error).message }) }
  }
  if (!rows.length && !errors.length) errors.push({ line: 1, message: 'File senza appezzamenti.' })
  return { rows, errors }
}
