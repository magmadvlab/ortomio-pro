type Vertex = { x: number; y: number }

function isVertex(value: unknown): value is Vertex {
  if (!value || typeof value !== 'object' || !('x' in value) || !('y' in value)) return false
  return typeof value.x === 'number' && Number.isFinite(value.x) &&
    typeof value.y === 'number' && Number.isFinite(value.y)
}

const same = (a: Vertex,b: Vertex) => a.x === b.x && a.y === b.y
const cross = (a: Vertex,b: Vertex,c: Vertex) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)

function intersects(a: Vertex,b: Vertex,c: Vertex,d: Vertex) {
  if (Math.max(a.x,b.x)<Math.min(c.x,d.x) || Math.max(c.x,d.x)<Math.min(a.x,b.x) ||
      Math.max(a.y,b.y)<Math.min(c.y,d.y) || Math.max(c.y,d.y)<Math.min(a.y,b.y)) return false
  return Math.sign(cross(a,b,c))*Math.sign(cross(a,b,d))<=0 &&
    Math.sign(cross(c,d,a))*Math.sign(cross(c,d,b))<=0
}

/** The visual planner stores planar centimetres. A missing or ambiguous outline has no measurable area. */
export function graphicSquareMeters(coordinates: unknown): number | null {
  if (!Array.isArray(coordinates) || !coordinates.every(isVertex)) return null
  const points = coordinates.filter((p,i) => !i || !same(p,coordinates[i-1]))
  if (points.length && same(points[0],points[points.length-1])) points.pop()
  if (points.length<3) return null
  let twiceArea = 0
  for (let i=0;i<points.length;i++) {
    const next=(i+1)%points.length
    const a=points[i], b=points[next]
    for (let j=i+2;j<points.length;j++) {
      if ((j+1)%points.length!==i && intersects(a,b,points[j],points[(j+1)%points.length])) return null
    }
    twiceArea+=cross(points[0],a,b)
  }
  const sqm=Math.abs(twiceArea)/20000
  return Number.isFinite(sqm) && sqm>0 ? sqm : null
}

export function graphicAreaCheck(registeredHa: number, graphicSqm: number | null, tolerance: number) {
  if (!Number.isFinite(registeredHa) || registeredHa<=0 || graphicSqm===null) return null
  const reference=registeredHa*10000
  const difference=Math.abs(graphicSqm-reference)
  const limit=reference*tolerance/100
  // Allow for floating-point conversion of hectares and centimetres only, before display rounding.
  const epsilon=Number.EPSILON*Math.max(reference,graphicSqm)*4
  return {percent:difference/reference*100,exceeds:difference-limit>epsilon}
}
