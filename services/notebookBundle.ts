import {strToU8,zipSync} from 'fflate'

export type BundleInput = {
  ids:string[]
  dataset:'campaign_notebook'|'phyto_register_eu'
  from:string
  to:string
  includeVoided:boolean
}

// Keep each authorized export unchanged. Never silently omit a rejected garden.
export async function notebookBundle(input:BundleInput, read:typeof fetch=fetch){
  const {ids,dataset,from,to,includeVoided}=input
  if(ids.length<2||new Set(ids).size!==ids.length||!from||!to||from>to)throw Error('invalid_selection')
  const files:Record<string,Uint8Array>={}
  const index=[]
  for(const [i,id] of ids.entries()){
    const params=new URLSearchParams({dataset,garden_id:id,from,to,schema:'v2',includeVoided:String(includeVoided)})
    if(dataset==='campaign_notebook')params.set('registers','1')
    const result=await read('/api/export/json?'+params,{cache:'no-store',credentials:'same-origin'})
    if(!result.ok)throw Error('export_unavailable')
    const raw=await result.arrayBuffer()
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('')
    const data=JSON.parse(new TextDecoder().decode(raw))
    if(hash!==result.headers.get('X-Content-SHA256') || data.schemaVersion!=='ortomio-notebook-v2' ||
      data.gardenId!==id || data.dataset!==dataset || data.period.from!==from || data.period.to!==to || !Array.isArray(data.rows))
      throw Error('export_mismatch')
    const file='orto-'+(i+1)+'.json'
    files[file]=new Uint8Array(raw)
    index.push({file,gardenId:id,gardenName:data.gardenName,rows:data.rows.length,sha256:hash})
  }
  files['indice.json']=strToU8(JSON.stringify({dataset,from,to,includeVoided,gardens:index},null,2))
  return zipSync(files)
}
