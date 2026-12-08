import { NextRequest, NextResponse } from 'next/server'
import { AccessError, getSupabaseClient, requireCron } from '@/lib/auth.server'
import { syncCatalog } from '@/services/ministryCatalog.server'

export const maxDuration=180

export async function GET(request:NextRequest) {
  try {
    requireCron(request)
    const result=await syncCatalog(getSupabaseClient())
    return NextResponse.json(result,{headers:{'Cache-Control':'no-store'}})
  } catch(error) {
    if(error instanceof AccessError) return NextResponse.json({error:error.code},{status:error.status})
    console.error('phyto_catalog_sync_failed',error instanceof Error ? error.name : 'error')
    return NextResponse.json({error:'catalog_unavailable'},{status:503})
  }
}
