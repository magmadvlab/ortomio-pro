import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { zipSync, strToU8 } from 'fflate'
import { accessErrorResponse, getSupabaseClient, requireUser } from '@/lib/auth.server'
import { loadAuthorizedExportDataset, renderExportJson, sha256Hex } from '@/services/regulatoryExportService.server'

const denied=()=>NextResponse.json({error:'export_unavailable'},{status:404,headers:{'Cache-Control':'private, no-store'}})

// Only grant IDs are accepted. Period, garden and owner come from immutable database columns.
export async function GET(request:NextRequest){
  try{
    const user=await requireUser(request)
    const input=z.array(z.uuid()).min(1).max(20).safeParse(request.nextUrl.searchParams.getAll('grant'))
    if(!input.success||new Set(input.data).size!==input.data.length)return denied()
    const db=getSupabaseClient()
    async function authorized(){
      const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date())
      const {data,error}=await db.from('notebook_export_grants')
        .select('id,garden_id,owner_id,period_from,period_to,gardens!inner(id,name,user_id,archived_at)')
        .in('id',input.data!).eq('recipient',user.id).eq('revoked',false).gte('expires_on',today)
      if(error||data?.length!==input.data!.length)return null
      const grants=data as unknown as {id:string;garden_id:string;owner_id:string;period_from:string;period_to:string;
        gardens:{id:string;name:string;user_id:string;archived_at:string|null}}[]
      if(new Set(grants.map(g=>g.garden_id)).size!==grants.length)return null
      return grants.every(g=>g.gardens?.user_id===g.owner_id&&!g.gardens.archived_at&&g.owner_id===grants[0].owner_id
        &&g.period_from===grants[0].period_from&&g.period_to===grants[0].period_to)?grants:null
    }
    const grants=await authorized()
    if(!grants)return denied()
    const files:Record<string,Uint8Array>={}
    const index=[],audit=[]
    let size=0
    for(const grant of grants){
      const envelope=await loadAuthorizedExportDataset(db,grant.gardens,'campaign_notebook',{
        from:grant.period_from,to:grant.period_to,v2:true,includeVoided:true,
      })
      if(!envelope.evidence)return denied()
      const bytes=renderExportJson(envelope)
      size+=bytes.length
      if(size>16_777_216)return denied()
      const sha256=sha256Hex(bytes),file=grant.garden_id+'.json'
      files[file]=bytes
      index.push({file,sha256,rows:envelope.rows.length,period:envelope.period,gardenName:envelope.gardenName})
      audit.push({user_id:user.id,garden_id:grant.garden_id,dataset:envelope.dataset,format:'json',
        schema_version:envelope.schemaVersion,period_from:grant.period_from,period_to:grant.period_to,
        row_count:envelope.rows.length,content_sha256:sha256,timezone:envelope.timezone,source_tables:envelope.sourceTables})
    }
    files['indice.json']=strToU8(JSON.stringify({scope:'Orti selezionati. Allegati originali esclusi.',index},null,2))
    const zip=zipSync(files)
    if(zip.length>4_194_304||!await authorized())return denied()
    const {error}=await db.from('export_audit_log').insert(audit)
    if(error)return denied()
    return new NextResponse(Uint8Array.from(zip).buffer,{headers:{
      'Cache-Control':'private, no-store','Content-Type':'application/zip',
      'Content-Disposition':'attachment; filename="quaderno-delega.zip"','X-Content-SHA256':sha256Hex(zip),
    }})
  }catch(e){return accessErrorResponse(e)??denied()}
}
