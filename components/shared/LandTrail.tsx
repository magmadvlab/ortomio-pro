import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { landQuery } from '@/services/workspaceNavigation'

export function LandTrail({garden,zone,rows,current,row}:{
  garden:string;zone?:string|null;rows?:boolean;current:string;row?:string|null
}) {
  const links = [
    ['Oggi','/app'],['Terreni','/app/garden?'+landQuery(garden)],
    ...(zone?[['Zone','/app/garden/zones?'+landQuery(garden)]]:[]),
    ...(rows?[['Filari','/app/garden/rows?'+landQuery(garden,zone)+(row?'#row-'+encodeURIComponent(row):'')]]:[]),
  ]
  return <nav aria-label="Percorso" className="mb-3 flex flex-wrap items-center gap-x-2 text-sm text-emerald-900">
    {links.map(([name,href])=><Link className="inline-flex min-h-10 items-center gap-2 hover:underline" key={name} href={href}>
      {name}<ChevronRight aria-hidden size={14}/>
    </Link>)}
    <span aria-current="page" className="text-gray-600">{current}</span>
  </nav>
}
