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

export function productMatches(product:{name:string;activeIngredient?:string;registrationNumber?:string},query:string) {
  const term=query.trim().replace(/\s+/g,' ').toLocaleLowerCase('it')
  return [product.name,product.activeIngredient,product.registrationNumber].some(value=>
    value?.toLocaleLowerCase('it').includes(term)) ||
    (!!product.registrationNumber && catalogNumber(product.registrationNumber)===catalogNumber(term))
}

export function catalogNumber(input:string) {
  const number=input.trim()
  return /^[0-9]{1,6}$/.test(number)?number.padStart(6,'0'):number
}
