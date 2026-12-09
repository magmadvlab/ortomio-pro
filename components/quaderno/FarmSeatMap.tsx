'use client'

import { useEffect, useRef } from 'react'
import type { CircleMarker, Map as LeafletMap } from 'leaflet'
import 'leaflet/dist/leaflet.css'

export function FarmSeatMap({ point, onPick }: {
  point: [number, number] | null
  onPick?: (point: [number, number]) => void
}) {
  const element = useRef<HTMLDivElement>(null)
  const mapRef = useRef<LeafletMap | null>(null)
  const marker = useRef<CircleMarker | null>(null)
  const currentPoint = useRef(point)
  const pick = useRef(onPick)
  useEffect(() => { pick.current = onPick }, [onPick])
  useEffect(() => {
    currentPoint.current = point
    const map = mapRef.current
    if (!map || !marker.current) return
    if (point) {
      marker.current.setLatLng(point).addTo(map)
      if (!map.getBounds().contains(point)) map.setView(point, 15)
    } else marker.current.remove()
  }, [point])
  useEffect(() => {
    let active = true
    let map: LeafletMap | undefined
    void import('leaflet').then(L => {
      if (!active || !element.current) return
      const start = currentPoint.current
      map = L.map(element.current).setView(start ?? [42.5, 12.5], start ? 15 : 5)
      mapRef.current = map
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map)
      marker.current = L.circleMarker(start ?? [0, 0], { radius: 8, interactive: false })
      if (start) marker.current.addTo(map)
      map.on('click', event => {
        const {lat, lng} = event.latlng.wrap()
        pick.current?.([Number(lat.toFixed(6)), Number(lng.toFixed(6))])
      })
    })
    return () => { active = false; map?.remove(); mapRef.current = null; marker.current = null }
  }, [])
  return <div ref={element} aria-label="Mappa della sede legale" className="relative z-0 h-72 rounded-lg border" />
}
