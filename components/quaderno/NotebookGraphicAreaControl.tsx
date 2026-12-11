'use client'

import { useCallback } from 'react'
import { graphicAreaCheck, graphicSquareMeters } from '@/services/notebookGraphicArea'
import { planPages } from '@/services/cultivationPlan'
import { readNotebookSettings } from '@/services/notebookSettings'
import { planClient, PlanList } from './PlanList'

const number = new Intl.NumberFormat('it-IT',{maximumFractionDigits:8})

export function NotebookGraphicAreaControl({garden,parcel}:{garden:string;parcel:string}) {
  const load=useCallback(async()=>{
    const db=planClient()
    const [settings,plots]=await Promise.all([
      readNotebookSettings(db,garden),
      planPages(offset=>{
        let query=db.from('farm_parcels').select('id,name,area_ha,zone:garden_zones!zone_id(garden_id,coordinates)')
          .eq('garden_id',garden).eq('zone.garden_id',garden)
        if(parcel) query=query.eq('id',parcel)
        return query.order('name').order('id').range(offset,offset+99)
          .returns<{id:string;name:string;area_ha:number;zone:{coordinates:unknown}|null}[]>()
      })
    ])
    return plots.map(plot=>{
      const sqm=graphicSquareMeters(plot.zone?.coordinates)
      return {...plot,sqm,tolerance:settings.graphic_area_tolerance,
        check:graphicAreaCheck(plot.area_ha,sqm,settings.graphic_area_tolerance)}
    })
  },[garden,parcel])
  return <section aria-label="Controllo superfici grafiche" className="rounded-xl border p-4 text-sm">
    <PlanList title="Controllo superfici grafiche" load={load} empty="Nessun appezzamento da confrontare.">{rows=><>
      <p>Tolleranza {number.format(rows[0].tolerance)}% rispetto alla superficie registrata dell’appezzamento. Il limite è incluso.</p>
      <ul className="divide-y">{rows.map(row=><li key={row.id} className="py-2">
        <strong>{row.name}</strong> · Registrata {number.format(row.area_ha)} ha
        {row.sqm!==null && <> · Grafica {number.format(row.sqm/10000)} ha</>}
        {row.check ? <> · Scostamento {number.format(row.check.percent)}% · <strong>{row.check.exceeds?'Sopra soglia':'Entro tolleranza'}</strong></>
          : <> · Non verificabile · {row.zone?'Verifica poligono e superficie registrata.':'Manca una zona grafica collegata.'}</>}
      </li>)}</ul>
    </>}</PlanList>
  </section>
}
