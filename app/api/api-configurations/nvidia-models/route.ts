import { visionModels } from '@/lib/ai/nvidiaModels'

export async function GET() {
  try {
    const response = await fetch('https://integrate.api.nvidia.com/v1/models', {
      next: {revalidate: 1800}, redirect: 'error', signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) throw new Error()
    const {data} = await response.json()
    const ids = new Set(data.map((item: {id: string}) => item.id))
    return Response.json({models: visionModels.filter(model => ids.has(model.id)), live: true})
  } catch {
    return Response.json({models: visionModels, live: false}, {headers: {'Cache-Control':'no-store'}})
  }
}
