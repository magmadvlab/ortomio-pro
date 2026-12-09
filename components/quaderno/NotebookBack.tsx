'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { notebookReturn } from '@/services/workspaceNavigation'

export function NotebookBack() {
  const href = notebookReturn(useSearchParams().get('returnTo'))
  return href && <Link className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-emerald-800 hover:underline" href={href}>
    <ArrowLeft size={17}/>Torna al Quaderno
  </Link>
}
