import { NextRequest, NextResponse } from 'next/server'
import { accessErrorResponse,getSupabaseClient,requireGardenAccess } from '@/lib/auth.server'
import { registerSections } from '@/services/notebookRegisterReport'
import { notebookBundle } from '@/services/notebookBundle.server'
import { loadAuthorizedExportDataset,sha256Hex } from '@/services/regulatoryExportService.server'

export async function GET(request:NextRequest){
  try{
    const id=request.nextUrl.searchParams.get('garden_id')??''
    const {user,garden}=await requireGardenAccess(request,id)
    const db=getSupabaseClient()
    const {data,error}=await db.rpc('notebook_private_copy',{p_garden:id,p_owner:user.id})
    if(error||!data?.shared||!data?.data||!Array.isArray(data.data.treatment_register))throw new Error('copy_unavailable')
    const envelope=await loadAuthorizedExportDataset(db,garden,'campaign_notebook',{v2:true,includeVoided:true,snapshot:data.data})
    envelope.registers=registerSections.parse(data.registers)
    const content=notebookBundle(envelope,data)
    if(content.length>4_194_304)return NextResponse.json({error:'Copia oltre 4 MB. Esporta i singoli periodi.'},{status:413})
    const digest=sha256Hex(content)
    const {error:auditError}=await db.from('export_audit_log').insert({
      user_id:user.id,garden_id:id,dataset:envelope.dataset,format:'zip',schema_version:envelope.schemaVersion,
      row_count:envelope.rows.length+envelope.registers.reduce((sum,section)=>sum+section.rows.length,0),content_sha256:digest,timezone:envelope.timezone,
      source_tables:[...new Set([...envelope.sourceTables,...Object.keys(data.shared),'notebook_imports','treatment_register_revisions','notebook_cases','notebook_documents'])],
    })
    if(auditError)throw new Error('audit_failed')
    return new NextResponse(Uint8Array.from(content).buffer,{headers:{
      'Content-Type':'application/zip','Cache-Control':'private, no-store','X-Content-SHA256':digest,
      'Content-Disposition':'attachment; filename="quaderno-privato.zip"'
    }})
  }catch(e){return accessErrorResponse(e)??NextResponse.json({error:'copy_unavailable'},{status:503})}
}
