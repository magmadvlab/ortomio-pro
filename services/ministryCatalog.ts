export const ministryUrl='https://www.dati.salute.gov.it/it/dataset/fitosanitari/'

export type OfficialProduct = {
  registration_number:string
  name:string
  active_ingredient:string|null
  status:string
  authorization_expires:string|null
  revoked_from:string|null
  source_date:string
}

// A conservative filter for prefilling a form, never a decision on permitted uses.
export function canCopyProduct(product: OfficialProduct, day:string) {
  return /^(Autorizzato|Ri-registrato|Rinnovato)( |$)/.test(product.status)
    && !!product.authorization_expires && product.authorization_expires>=day
    && !product.revoked_from && !!product.active_ingredient
}

export function catalogNumber(input:string) {
  const number=input.trim()
  return /^[0-9]{1,6}$/.test(number)?number.padStart(6,'0'):number
}
