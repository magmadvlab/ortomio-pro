import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ministryUrl, type OfficialProduct } from './ministryCatalog'

function checkedDate(iso:string) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(Date.parse(iso)) || new Date(iso).toISOString().slice(0,10)!==iso)
    throw Error('catalog_invalid_date')
  return iso
}

export function catalogSource(html:string) {
  const match=html.match(/href=["'](\/sites\/default\/files\/opendata\/PROD_FTS_6_(\d{4})(\d{2})(\d{2})\.json)["']/)
  if(!match) throw Error('catalog_download_missing')
  const date=checkedDate([match[2],match[3],match[4]].join('-'))
  return {date,url:new URL(match[1],ministryUrl).href}
}

function dateOrNull(value:string) {
  if(value==='-') return null
  if(!/^\d{2}\/\d{2}\/\d{4}$/.test(value)) throw Error('catalog_invalid_date')
  return checkedDate(value.split('/').reverse().join('-'))
}

export function parseCatalog(raw:unknown): Omit<OfficialProduct,'source_date'>[] {
  if(!Array.isArray(raw) || !raw.length) throw Error('catalog_invalid_format')
  const seen=new Set<string>()
  return raw.map(item=>{
    function field(key:string) {
      const value=item?.[key]
      if(typeof value!=='string' || !value.trim() || value.includes('\u0000')) throw Error('catalog_invalid_field')
      return value.trim()
    }
    const registration_number=field('num_registrazione')
    if(!/^\d{6}$/.test(registration_number)||seen.has(registration_number)) throw Error('catalog_invalid_number')
    seen.add(registration_number)
    const ingredient=field('sostanze_attive')
    return {
      registration_number,name:field('denominazione_prodotto'),status:field('stato_amministrativo'),
      active_ingredient:ingredient==='-'?null:ingredient,
      authorization_expires:dateOrNull(field('data_scadenza_autorizzazione')),
      revoked_from:dateOrNull(field('data_decorrenza_revoca')),
    }
  })
}

export async function syncCatalog(db:Pick<SupabaseClient,'rpc'>,download:typeof fetch=fetch) {
  async function get(url:string){
    const res=await download(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000)})
    if(!res.ok) throw Error('catalog_download_failed')
    return res
  }
  const source=catalogSource(await (await get(ministryUrl)).text())
  const rows=parseCatalog(await (await get(source.url)).json())
  // The November 2026 full release contains 17,754 records including revoked ones.
  if(rows.length<15000) throw Error('catalog_incomplete')
  const {data,error}=await db.rpc('publish_phyto_catalog',{p_source_date:source.date,p_rows:rows})
  if(error || typeof data!=='number') throw Error('catalog_publication_failed')
  return {sourceDate:source.date,rows:data}
}
