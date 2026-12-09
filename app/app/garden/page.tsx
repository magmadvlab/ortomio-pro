'use client'

import { useState, useEffect } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useStorage } from '@/packages/core/hooks/useStorage'
import { Garden } from '@/types'
import { ChevronRight, Sprout, Grid3x3, MapPin, Settings, Calendar } from 'lucide-react'
import { landQuery } from '@/services/workspaceNavigation'
import Link from 'next/link'
import { gardenManagementHref } from '@/lib/gardens/navigation'

export default function GardenHubPage() {
  const { storageProvider } = useStorage()
  const searchParams = useSearchParams()
  const router = useRouter()
  
  const [gardens, setGardens] = useState<Garden[]>([])
  const [selectedGarden, setSelectedGarden] = useState<Garden | null>(null)
  const [loading, setLoading] = useState(true)

  const gardenId = searchParams.get('garden')

  useEffect(() => {
    let current=true
    setLoading(true)
    const loadData = async () => {
      try {
        const allGardens = await storageProvider.getGardens()
        if(!current)return
        // Filtra: escludi colture specializzate (hanno le loro pagine dedicate)
        const specializedTypes = ['Orchard', 'OliveGrove', 'Vineyard']
        const target = allGardens.find(g => g.id === gardenId)
        if (target && specializedTypes.includes(target.gardenType || '')) {
          router.replace(gardenManagementHref(target))
          return
        }
        const loadedGardens = allGardens.filter(g => !specializedTypes.includes(g.gardenType || ''))
        setGardens(allGardens)
        
        let lastGarden:string|null=null
        try { lastGarden=localStorage.getItem('ortoLastUsedGardenId') } catch {}
        const garden = gardenId 
          ? loadedGardens.find(g => g.id === gardenId)
          : loadedGardens.find(item=>item.id===lastGarden) ?? loadedGardens[0] ?? allGardens[0]
        
        setSelectedGarden(garden ?? null)
      } catch (error) {
        console.error('Error loading gardens:', error)
      } finally {
        if(current)setLoading(false)
      }
    }
    loadData()
    return ()=>{current=false}
  }, [storageProvider, gardenId, router])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-600">Caricamento...</p>
      </div>
    )
  }

  if (!selectedGarden && gardenId) return <div className="workspace">Terreno non disponibile. <Link className="underline" href="/app/garden">Torna ai terreni</Link></div>
  if (!selectedGarden) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center p-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Nessun orto trovato</h2>
          <p className="text-gray-600 mb-6">Crea il tuo primo orto per iniziare</p>
          <Link
            href="/app/settings?section=gardens"
            className="bg-green-600 text-white px-6 py-3 rounded-lg hover:bg-green-700 transition-colors"
          >
            Crea Orto
          </Link>
        </div>
      </div>
    )
  }

  const sections = [
    ['Zone','Superficie, rotazioni e storico del suolo','/app/garden/zones',MapPin],
    ['Filari','Disposizione, irrigazione e storico delle colture','/app/garden/rows',Grid3x3],
    ['Piante','Consulta le piante o aggiungine una','/app/plants',Sprout],
    ['Pianificazione','Organizza le colture per stagione','/app/garden/planning',Calendar],
  ] as const
  return <div className="workspace space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h1>Terreni</h1><p className="mt-2 text-sm text-[#58695f]">Seleziona un orto per gestirne zone, filari e piante.</p></div>
      <Link href="/app/settings?section=gardens" className="workspace-button"><Settings size={17}/>Gestisci orti</Link>
    </div>
    <div className="grid items-start gap-5 md:grid-cols-[minmax(230px,1fr)_2fr]">
      <section className="workspace-panel"><h2 className="mb-3 text-lg font-semibold">I miei orti</h2>
        {gardens.map(g=><Link key={g.id} href={gardenManagementHref(g)} aria-current={g.id===selectedGarden.id?'page':undefined}
          className="flex min-h-12 items-center justify-between gap-2 rounded-xl px-3 text-sm hover:bg-gray-50 aria-[current]:bg-emerald-50 aria-[current]:font-semibold aria-[current]:text-emerald-900">
          <span className="break-all">{g.name}</span><ChevronRight size={16}/>
        </Link>)}
      </section>
      <section className="workspace-panel"><h2 className="break-words text-xl font-semibold">{selectedGarden.name}</h2>
        {['Orchard','Vineyard','OliveGrove'].includes(selectedGarden.gardenType || '') ?
          <Link className="workspace-row" href={gardenManagementHref(selectedGarden)}>Apri gestione dedicata <ChevronRight size={18}/></Link> :
          sections.map(([title,description,path,Icon])=><Link className="workspace-row" key={path} href={path+'?'+landQuery(selectedGarden.id)}>
            <span className="workspace-icon"><Icon size={20}/></span>
            <div className="flex-1"><strong className="text-base">{title}</strong><p className="mt-1 text-[#58695f]">{description}</p></div>
            <ChevronRight size={18}/>
          </Link>)}
      </section>
    </div>
  </div>
}
