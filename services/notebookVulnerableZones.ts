import {z} from 'zod'
import {polygonArea,zoneRelation} from '../lib/prescription/zoneMetrics'
import type {CampaignPeriod} from './notebookCampaign'
import regions from '../data/notebookRegions.json'

const coordinates=z.array(z.array(z.tuple([z.number(),z.number()])))
const geometry=z.discriminatedUnion('type',[
 z.object({type:z.literal('Polygon'),coordinates}),
 z.object({type:z.literal('MultiPolygon'),coordinates:z.array(coordinates).min(1)})
])
const layer=z.object({
 type:z.literal('FeatureCollection'),crs:z.never().optional(),
 regione:z.enum(Object.keys(regions)),fonte:z.url({protocol:/^https$/}),versione:z.string().trim().min(1).max(200),
 dal:z.iso.date(),al:z.iso.date(),
 features:z.array(z.object({type:z.literal('Feature'),geometry,
   properties:z.object({zona:z.enum(['ZVN','NON_ZVN'])})})).min(1).max(500)
})
type Shape=number[][][]
export type ZoneEvidence={zone?:string;region?:string;note:string}
export function identifyZone(raw:unknown,plans:unknown[],parcel:string,period:CampaignPeriod):ZoneEvidence{
 const map=layer.parse(raw)
 const ref=[map.regione,map.versione,map.fonte,map.dal,map.al].join(' · ')
 const uncertain=(reason:string)=>({note:reason+' · '+ref})
 if(map.dal>period.from||map.al<period.to)return uncertain('Cartografia fuori periodo')
 const plots=new Map<string,Shape>()
 for(const plan of plans){
  if(plan==null)continue
  if(!Array.isArray(plan))throw Error('Piano grafico non leggibile')
  for(const row of plan){
   if(row.parcel!==parcel||row.start>period.to||row.end<period.from)continue
   const shape=geometry.parse(row.geometry)
   if(shape.type!=='Polygon')throw Error('Unità non supportata')
   plots.set(JSON.stringify(shape.coordinates),shape.coordinates)
  }
 }
 if(plots.size!==1)return uncertain('Geometria assente o più unità distinte')
 const plot=[...plots.values()][0]
 const size=(rings:Shape)=>rings.reduce((sum,r)=>sum+r.length,0)
 if(size(plot)>1500)throw Error('Unità troppo complessa')
 polygonArea(plot)
 let vertices=0
 const hits:string[]=[]
 for(const feature of map.features){
  const g=feature.geometry
  for(const polygon of g.type==='Polygon'?[g.coordinates]:g.coordinates){
   vertices+=size(polygon)
   if(size(polygon)>1500||vertices>12000)throw Error('Ritaglia la cartografia intorno alla particella')
   polygonArea(polygon)
   const relation=zoneRelation(plot,polygon)
   if(relation==='boundary')return uncertain('Perimetro attraversato o a contatto')
   if(relation==='inside')hits.push(feature.properties.zona)
  }
 }
 if(hits.length!==1)return uncertain(hits.length?'Classificazioni sovrapposte':'Copertura assente')
 return {region:map.regione,zone:hits[0],note:hits[0]+' · '+ref}
}
