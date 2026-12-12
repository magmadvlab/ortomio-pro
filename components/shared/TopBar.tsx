'use client'

import SatelliteActivation from '@/components/ndvi/SatelliteActivation'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRef, useState } from 'react'
import { BookOpen, CalendarDays, HelpCircle, Map, Menu, X } from 'lucide-react'
import { CAPABILITIES, getEnabledFeaturesForAccess, getVisibleCapabilities } from '@/config/capabilities'
import { useCapabilities } from '@/components/capabilities/CapabilityProvider'
import { CapabilityBadge, CapabilityIconView } from '@/components/capabilities/CapabilityVisuals'
import { LivingMark } from '@/components/living/LivingMark'
import AuthStatus from './AuthStatus'
import { UI_LAYERS } from './uiLayers'

export function useWorkspaceLinks() {
  const { access } = useCapabilities()
  return getVisibleCapabilities(access, 'desktop', getEnabledFeaturesForAccess(access)).filter(item => item.route)
}

const primary = [
  ['dashboard', 'Oggi', CalendarDays],
  ['quaderno', 'Quaderno', BookOpen],
  ['garden', 'Terreni', Map],
] as const

export default function TopBar() {
  const pathname = usePathname()
  const links = useWorkspaceLinks()
  const { access, loading } = useCapabilities()
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const satelliteHelp = !loading && !access.providers.sentinel && /ndvi|satellit|sentinel|copernicus/i.test(query)
  const matches = links.filter(item => [item.label, item.group, item.description,
    primary.find(([id]) => id === item.id)?.[1]].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const section = CAPABILITIES.filter(item => item.route && item.id !== 'help' &&
    (pathname === item.route || (item.route !== '/app' && pathname.startsWith(item.route + '/'))))
    .sort((a, b) => (b.route?.length ?? 0) - (a.route?.length ?? 0))[0]
  return <header className="sticky top-0 border-b border-[#dfe5dc] bg-white text-[#1b322b]" style={{zIndex:UI_LAYERS.topBar}}>
    <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-2 px-3 lg:px-7">
      <Link href="/app" className="flex items-center py-2 text-xl font-bold tracking-tight">
        <LivingMark/>OrtoMio <span className="ml-1 text-xs tracking-wide text-emerald-800">PRO</span>
      </Link>
      <nav aria-label="Navigazione principale" className="order-last flex w-full justify-around text-xs font-semibold sm:text-sm lg:order-none lg:w-auto lg:gap-4">
        {primary.map(([id,label,Icon]) => {
          const item = links.find(link => link.id === id)
          const active = section?.id === id
          return item && <Link key={id} href={item.route!} aria-current={active?'page':undefined} className="workspace-tab">
            <Icon size={18}/>{label}
          </Link>
        })}
        <button className="workspace-tab" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}><Menu size={18}/>Menu</button>
        <Link className="workspace-tab" href="/app/help" aria-label="Apri il manuale completo" aria-current={pathname==='/app/help'?'page':undefined}><HelpCircle size={18}/>Guida</Link>
      </nav>
      <div className="flex items-center gap-1">
        {section?.helpHref && <Link href={section.helpHref} className="flex min-h-11 items-center gap-2 px-2 text-sm text-green-800"
          aria-label={'Guida alla sezione '+section.label} title={'Guida alla sezione '+section.label}>
          <HelpCircle size={18}/><span className="hidden xl:inline">Guida sezione</span>
        </Link>}
        <AuthStatus/>
      </div>
    </div>
    <dialog ref={dialog} onClose={()=>setQuery('')} aria-labelledby="menu-heading" className="m-auto max-h-[85dvh] w-[min(94vw,900px)] rounded-2xl bg-white p-5 text-inherit shadow-xl backdrop:bg-black/35">
      <div className="mb-3 flex items-center justify-between"><h2 id="menu-heading" className="text-xl font-semibold">Menu</h2>
        <button aria-label="Chiudi menu" className="p-3" onClick={()=>dialog.current?.close()}><X size={20}/></button>
      </div>
      <input type="search" aria-label="Cerca una sezione" className="w-full rounded-lg border p-3" placeholder="Cerca una sezione" value={query} onChange={e=>setQuery(e.target.value)}/>
      {satelliteHelp && <SatelliteActivation onNavigate={() => dialog.current?.close()} />}
      {!satelliteHelp && !matches.length && <p className="pt-4" role="status">Nessuna sezione trovata.</p>}
      <div className="grid gap-5 pt-5 sm:grid-cols-2 lg:grid-cols-3">
        {[...new Set(matches.map(item=>item.group))].map(group=><section key={group}>
          <h3 className="mb-2 px-2 text-xs font-semibold text-slate-600">{group}</h3>
          {matches.filter(item=>item.group===group).map(item=><Link key={item.id} prefetch={false} href={item.route!}
            onClick={()=>dialog.current?.close()} className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm hover:bg-emerald-50">
            <CapabilityIconView icon={item.icon}/>{primary.find(([id])=>id===item.id)?.[1]??item.label}<CapabilityBadge capability={item} showBeta={false}/>
          </Link>)}
        </section>)}
      </div>
    </dialog>
  </header>
}
