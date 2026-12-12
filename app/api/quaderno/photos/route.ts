import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { z } from 'zod'
import { accessErrorResponse, getSupabaseClient, requireGardenAccess } from '@/lib/auth.server'
import { isDocumentType } from '@/services/notebookDossier'
import { reportSchema } from '@/types/plantPhotoReport'

const fail = (status:number) => NextResponse.json({error:'photo_unavailable'},{status})
const hash = (bytes:Uint8Array) => createHash('sha256').update(bytes).digest('hex')

export async function POST(req:NextRequest) {
  try {
    if(req.headers.get('sec-fetch-site')==='cross-site') return fail(403)
    const garden=req.nextUrl.searchParams.get('garden') || ''
    const {user,garden:owned}=await requireGardenAccess(req,garden)
    if(owned.archived_at) return fail(403)
    if(Number(req.headers.get('content-length'))>4300000) return fail(413)
    const db=getSupabaseClient()
    const form=await req.formData()
    const ids=z.object({plant:z.uuid().optional(),legacy:z.uuid().optional()}).safeParse(Object.fromEntries(form))
    if(!ids.success) return fail(400)
    const {plant,legacy}=ids.data
    const field=form.has('reference')?z.object({
      title:z.string().trim().min(1).max(200),reference:z.iso.date(),campaign:z.coerce.number().int().min(1900).max(2200)
    }).safeParse(Object.fromEntries(form)):null
    if(field&&(!field.success||plant)) return fail(400)
    if(legacy&&!plant) return fail(400)
    if(plant){
      const check=await db.from('garden_plants').select('id').eq('garden_id',garden).eq('id',plant).maybeSingle()
      if(!check.data) return fail(404)
    }
    const file=form.get('file')
    if(!(file instanceof File)||!file.size||file.size>4194304) return fail(400)
    const bytes=new Uint8Array(await file.arrayBuffer())
    if(!['image/jpeg','image/png'].includes(file.type)||isDocumentType(bytes)!==file.type) return fail(415)
    try {
      await sharp(bytes,{limitInputPixels:20000000,failOn:'warning'}).resize(64,64).toBuffer()
    } catch { return fail(415) }
    const digest=hash(bytes)
    const path=garden+'/photos/'+digest
    const bucket=db.storage.from('notebook-private')
    // A concurrent retry may have won the upload. Verify the stored bytes in either case.
    await bucket.upload(path,bytes,{contentType:file.type,upsert:false})
    // Storage can report different conflict codes while the winning upload is still committing.
    // Only the verified object, never the upload response alone, permits the DB write.
    let verified=false
    for(const delay of [0,80,240,600]){
      if(delay) await new Promise(resolve=>setTimeout(resolve,delay))
      const stored=await bucket.download(path)
      if(!stored.data) continue
      if(hash(new Uint8Array(await stored.data.arrayBuffer()))!==digest) return fail(409)
      verified=true
      break
    }
    if(!verified) return fail(503)
    const {data:id,error}=await db.rpc('archive_field_photo',{
      owner_id:user.id,garden,plant:plant??null,legacy:legacy??null,digest_hex:digest,byte_count:bytes.length,
      field_title:field?.data?.title??null,field_date:field?.data?.reference??null,field_campaign:field?.data?.campaign??null
    })
    if(error||!id) return fail(409)
    if(!plant&&!field){
      const {data,error:readError}=await db.from('notebook_documents').select('photo_report')
        .eq('garden_id',garden).eq('id',id).single()
      if(readError) return fail(503)
      return NextResponse.json({id,report:data.photo_report})
    }
    return NextResponse.json({id})
  } catch(e) { return accessErrorResponse(e)??fail(503) }
}

export async function PATCH(req:NextRequest) {
  try {
    if(req.headers.get('sec-fetch-site')==='cross-site') return fail(403)
    const garden=req.nextUrl.searchParams.get('garden') || ''
    const {garden:owned}=await requireGardenAccess(req,garden)
    if(owned.archived_at) return fail(403)
    const input=z.object({id:z.uuid(),report:reportSchema}).safeParse(await req.json())
    if(!input.success) return fail(400)
    const {data}=await getSupabaseClient().from('notebook_documents')
      .update({photo_report:{...input.data.report,analyzedAt:new Date().toISOString()}})
      .eq('garden_id',garden).eq('id',input.data.id).not('photo_bytes','is',null)
      .is('photo_report',null).select('id').maybeSingle()
    return data?NextResponse.json(data):fail(409)
  } catch(e) { return accessErrorResponse(e)??fail(503) }
}
