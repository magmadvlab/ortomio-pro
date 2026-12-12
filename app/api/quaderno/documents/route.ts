import { NextRequest, NextResponse } from 'next/server'
import { createHash, randomUUID } from 'node:crypto'
import { accessErrorResponse, getSupabaseClient, requireGardenAccess } from '@/lib/auth.server'
import { documentKinds, isDocumentType } from '@/services/notebookDossier'
import { z } from 'zod'
import sharp from 'sharp'

const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
const bucket='notebook-private'
const error=(status:number)=>NextResponse.json({error:'document_unavailable'},{status,headers})
const meta=z.object({campaign:z.coerce.number().int().min(1900).max(2200),title:z.string().trim().min(1).max(200),
  category:z.enum(documentKinds),reference:z.string().trim().max(250),valid_until:z.union([z.iso.date(),z.literal('')]),
  supersedes:z.union([z.uuid(),z.literal('')]),reason:z.string().trim().max(500)})
export async function GET(req:NextRequest){
  try{
    const garden=req.nextUrl.searchParams.get('garden')??''
    await requireGardenAccess(req,garden)
    const db=getSupabaseClient()
    const id=req.nextUrl.searchParams.get('id')
    if(!id||!z.uuid().safeParse(id).success)return error(400)
    const {data}=await db.from('notebook_documents').select('path,sha256').eq('garden_id',garden).eq('id',id).maybeSingle()
    if(!data||!data.path.startsWith(garden+'/'))return error(404)
    const file=await db.storage.from(bucket).download(data.path)
    if(!file.data)return error(503)
    const body=await file.data.arrayBuffer()
    const mime=isDocumentType(new Uint8Array(body))
    if(!mime||createHash('sha256').update(new Uint8Array(body)).digest('hex')!==data.sha256)return error(409)
    if(req.nextUrl.searchParams.get('preview')==='1'&&mime.startsWith('image/')){
      const thumb=await sharp(body,{limitInputPixels:20000000}).rotate().resize(480,360,{fit:'inside',withoutEnlargement:true}).jpeg().toBuffer()
      return new NextResponse(Uint8Array.from(thumb).buffer,{headers:{...headers,'Content-Type':'image/jpeg'}})
    }
    return new NextResponse(body,{headers:{...headers,'Content-Type':mime,'Content-Disposition':'attachment; filename="'+id+'.'+mime.split('/')[1]+'"'}})
  }catch(e){return accessErrorResponse(e)??error(503)}
}
export async function POST(req:NextRequest){
  try{
    if(req.headers.get('sec-fetch-site')==='cross-site')return error(403)
    const garden=req.nextUrl.searchParams.get('garden')??''
    const {user,garden:owned}=await requireGardenAccess(req,garden)
    if('archived_at' in owned && owned.archived_at)return error(403)
    if(Number(req.headers.get('content-length'))>4_300_000)return error(413)
    const form=await req.formData()
    const parsed=meta.safeParse(Object.fromEntries(form))
    const file=form.get('file')
    if(!parsed.success||!(file instanceof File)||!file.size||file.size>4_194_304)return error(400)
    const m=parsed.data
    const company=form.get('company_document')==='true'
    const start=z.union([z.iso.date(),z.literal('')]).safeParse(form.get('valid_from')??'')
    if(!start.success||(start.data&&m.valid_until&&start.data>m.valid_until))return error(400)
    if(m.supersedes&&!m.reason)return error(400)
    const bytes=new Uint8Array(await file.arrayBuffer())
    const mime=isDocumentType(bytes)
    if(!mime||(company&&mime!=='application/pdf')||file.type!==mime||(m.category==='Fotografia di campo'&&!mime.startsWith('image/')))return error(415)
    const db=getSupabaseClient(), id=randomUUID(), path=garden+'/'+randomUUID()
    const storage=db.storage.from(bucket)
    const upload=await storage.upload(path,bytes,{contentType:mime,upsert:false})
    if(upload.error)return error(503)
    const {error:failed}=await db.from('notebook_documents').insert({...m,id,created_by:user.id,garden_id:garden,path,
      valid_until:m.valid_until||null,...(company?{company_document:true,valid_from:start.data||null}:{}),supersedes:m.supersedes||null,sha256:createHash('sha256').update(bytes).digest('hex')})
    if(failed){
      // Se la risposta DB si è persa, un file già referenziato deve rimanere disponibile.
      const probe=await db.from('notebook_documents').select('id').eq('path',path).maybeSingle()
      if(!probe.error&&!probe.data)await storage.remove([path])
      if(!probe.data)return error(409)
    }
    return NextResponse.json({saved:true,id},{headers})
  }catch(e){return accessErrorResponse(e)??error(503)}
}
