import { NextRequest, NextResponse } from 'next/server'
import { AccessError, getSupabaseClient, requireCron } from '@/lib/auth.server'
import { syncCatalog } from '@/services/ministryCatalog.server'

export const maxDuration=180

export async function GET(request:NextRequest) {
  try {
    requireCron(request)
    const result=await syncCatalog(getSupabaseClient())
    console.info('phyto_catalog_synced',result.sourceDate,result.rows)
    return NextResponse.json(result,{headers:{'Cache-Control':'no-store'}})
  } catch(error) {
    if(error instanceof AccessError) return NextResponse.json({error:error.code},{status:error.status})
    const reason=error instanceof Error && /^catalog_[a-z0-9_]{1,60}$/i.test(error.message) ? error.message : 'unavailable'
    console.error('phyto_catalog_sync_failed',reason)
    return NextResponse.json({error:'catalog_unavailable'},{status:503})
  }
}
