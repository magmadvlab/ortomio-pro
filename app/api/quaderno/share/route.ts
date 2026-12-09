import { NextRequest, NextResponse } from 'next/server'
import { accessErrorResponse, getSupabaseClient, requireGardenAccess, requireUser } from '@/lib/auth.server'
import { createShare, shareCandidates, listShares, revokeShare, ShareError } from '@/services/notebookShare.server'

const noStore = { 'Cache-Control': 'private, no-store' }
const fail = (error: unknown) => {
  const access = accessErrorResponse(error)
  if (access) return access
  if (error instanceof ShareError) return NextResponse.json({ error: error.code }, { status: 400, headers: noStore })
  console.error('Condivisione registro non disponibile', error instanceof Error ? error.name : 'error')
  return NextResponse.json({ error: 'share_unavailable' }, { status: 503, headers: noStore })
}

export async function GET(request: NextRequest) {
  try {
    const gardenId = request.nextUrl.searchParams.get('garden_id') || ''
    const { user } = await requireGardenAccess(request, gardenId)
    const db = getSupabaseClient()
    const owner = { gardenId, userId: user.id }
    const from = request.nextUrl.searchParams.get('from') || ''
    const to = request.nextUrl.searchParams.get('to') || ''
    const treatments = from && to ? await shareCandidates(db, { ...owner, from, to }) : []
    return NextResponse.json({ shares: await listShares(db, owner), treatments }, { headers: noStore })
  } catch (error) { return fail(error) }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const gardenId = typeof body?.garden_id === 'string' ? body.garden_id : ''
    const days = body?.days
    const { user } = await requireGardenAccess(request, gardenId)
    const share = await createShare(getSupabaseClient(), {
      gardenId, userId: user.id, from: body.from, to: body.to, treatmentIds: body.treatmentIds,
      label: typeof body?.label === 'string' ? body.label : null, days,
    })
    return NextResponse.json({ id: share.id, expiresAt: share.expiresAt, url: `${request.nextUrl.origin}/registro-condiviso#${share.token}` }, { status: 201, headers: noStore })
  } catch (error) { return fail(error) }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const user = await requireUser(request)
    const id = typeof body?.id === 'string' ? body.id : ''
    if (!id) return NextResponse.json({ error: 'invalid_share' }, { status: 400, headers: noStore })
    const done = await revokeShare(getSupabaseClient(), { id, userId: user.id })
    return NextResponse.json({ revoked: done }, { status: done ? 200 : 404, headers: noStore })
  } catch (error) { return fail(error) }
}
