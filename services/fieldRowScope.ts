import { getLandZones } from './landZoneService'

export async function fieldRowScope(garden:string, zone:string|null, storage:{
  getGardenZone:(id:string)=>Promise<{id:string;gardenId:string}|null>
}) {
  if (!zone) return {id:undefined,name:''}
  const land = (await getLandZones(garden)).find(item=>item.id===zone && item.garden_id===garden)
  if (!land) throw new Error('Zona non disponibile per questo orto.')
  if (!land.garden_zone_id) throw new Error('Questa zona del terreno non è ancora collegata a una zona dei filari.')
  const linked=await storage.getGardenZone(land.garden_zone_id)
  if (!linked || linked.gardenId!==garden) throw new Error('Collegamento ai filari non disponibile per questo orto.')
  return {id:linked.id,name:land.zone_name}
}
