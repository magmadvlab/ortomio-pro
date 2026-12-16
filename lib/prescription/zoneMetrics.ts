import type { PrescriptionZone } from '@/types/prescriptionMaps'

type Ring = number[][]
type Zone = Pick<PrescriptionZone, 'geometry' | 'prescription'>
const rad = Math.PI / 180
const radius = 6371008.8
const cross = (a:number[], b:number[], p:number[]) =>
  (b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0])
const edges = (ring:Ring) => ring.slice(1).map((b,i)=>[ring[i],b])
const on = (a:number[],b:number[],p:number[]) => cross(a,b,p)===0 &&
  (p[0]-a[0])*(p[0]-b[0])<=0 && (p[1]-a[1])*(p[1]-b[1])<=0
function intersects([a,b]:Ring,[c,d]:Ring) {
  return on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)||
    (cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0)
}
function inside(ring:Ring,[x,y]:number[]) {
  return edges(ring).filter(([a,b])=>(a[1]>y)!==(b[1]>y) &&
    x<a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1])).length%2===1
}
function invalid():never {throw new Error('Poligono non valido. Controlla coordinate, chiusura e intersezioni.')}
export function polygonArea(rings:Ring[]) {
  if(!rings?.length) invalid()
  let area = 0
  for(const [i,ring] of rings.entries()){
    if(!Array.isArray(ring)||ring.length<4||ring.some(p=>!Array.isArray(p)||!Number.isFinite(p[0])||
      !Number.isFinite(p[1])||Math.abs(p[0])>180||Math.abs(p[1])>90)) invalid()
    const last=ring[ring.length-1]
    if(last[0]!==ring[0][0]||last[1]!==ring[0][1]) invalid()
    const segments=edges(ring)
    let sum=0
    for(const [j,[a,b]] of segments.entries()){
      if((a[0]===b[0]&&a[1]===b[1])||Math.abs(a[0]-b[0])>180) invalid()
      const c=segments[(j+1)%segments.length][1]
      if(on(a,b,c)||on(b,c,a)) invalid()
      for(let k=0;k<j-1;k++){
        if(k===0&&j===segments.length-1)continue
        if(intersects([a,b],segments[k]))invalid()
      }
      sum+=(b[0]-a[0])*rad*(Math.sin(a[1]*rad)+Math.sin(b[1]*rad))
    }
    for(let k=0;k<i;k++){
      const other=rings[k]
      if(segments.some(s=>edges(other).some(t=>intersects(s,t))))invalid()
      if(k===0?!inside(other,ring[0]):inside(other,ring[0])||inside(ring,other[0]))invalid()
    }
    if(!sum)invalid()
    area+=(i===0?1:-1)*Math.abs(sum)*radius**2/2
  }
  if(!(area>0))invalid()
  return area
}

// Compare open interior spans between consecutive vertex and edge-crossing heights.
// A shared edge has zero width and is permitted.
function overlap(a:Ring[],b:Ring[]){
  const left=a.flatMap(edges),right=b.flatMap(edges)
  const levels=new Set([...a,...b].flat().map(p=>p[1]))
  for(const [p,q] of left)for(const [r,s] of right){
    const u=cross(r,s,p),v=cross(r,s,q)
    if(u*v<0&&cross(p,q,r)*cross(p,q,s)<0)levels.add(p[1]+(q[1]-p[1])*u/(u-v))
  }
  const ys=[...levels].sort((x,y)=>x-y)
  for(let i=1;i<ys.length;i++){
    const y=(ys[i-1]+ys[i])/2
    const spans=(lines:Ring[])=>lines.filter(([p,q])=>(p[1]>y)!==(q[1]>y))
      .map(([p,q])=>p[0]+(q[0]-p[0])*(y-p[1])/(q[1]-p[1])).sort((x,z)=>x-z)
    const x=spans(left),z=spans(right)
    for(let j=0;j<x.length;j+=2)for(let k=0;k<z.length;k+=2)
      if(Math.min(x[j+1],z[k+1])-Math.max(x[j],z[k])>1e-12)return true
  }
  return false
}
export function measureZones<T extends Zone>(zones:T[]){
  if(!zones.length)throw new Error('Nessuna zona da misurare.')
  return zones.map((zone,i)=>{
    if(zone.geometry?.type!=='Polygon')invalid()
    const areaSqm=polygonArea(zone.geometry.coordinates)
    for(let j=0;j<i;j++)if(overlap(zones[j].geometry.coordinates,zone.geometry.coordinates))
      throw new Error('Zone sovrapposte: '+(j+1)+' e '+(i+1))
    return {...zone,areaSqm}
  })
}
export function quantity(zones:Pick<PrescriptionZone,'areaSqm'|'prescription'>[]){
  const unit=zones[0]?.prescription?.unit
  if(!unit || !/^[^/]+\/(ha|m²|m2)$/.test(unit) || zones.some(z=>z.prescription?.unit!==unit||
    !Number.isFinite(z.prescription.applicationRate)||z.prescription.applicationRate<0||!(z.areaSqm>0)))return null
  return {value:zones.reduce((s,z)=>s+z.areaSqm*z.prescription.applicationRate,0)/(unit.endsWith('/ha')?10000:1),unit:unit.split('/')[0]}
}


/** Conservative relation for validated WGS84 polygons, including holes. */
export function zoneRelation(plot:Ring[],zone:Ring[]){
  const contains=(shape:Ring[],p:number[])=>inside(shape[0],p)&&!shape.slice(1).some(r=>inside(r,p))
  const a=plot.flatMap(edges),b=zone.flatMap(edges)
  const near=([x,y]:Ring,p:number[])=>Math.abs(cross(x,y,p))<=1e-10*Math.hypot(y[0]-x[0],y[1]-x[1])&&
    p.every((v,i)=>v>=Math.min(x[i],y[i])-1e-10&&v<=Math.max(x[i],y[i])+1e-10)
  for(const s of a)for(const t of b){
    if(intersects(s,t)||near(s,t[0])||near(t,s[0]))return 'boundary'
  }
  if(zone.some(r=>contains(plot,r[0])))return 'boundary'
  return contains(zone,plot[0][0])?'inside':'outside'
}
