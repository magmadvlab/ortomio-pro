'use client'

import { Component, createContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { decideLiving } from './math'

export interface IconProps {
  fallback: ReactNode
  label: string
  className?: string
}

export const SceneContext = createContext({
  visible: false,
  ready: () => {},
  failed: () => {},
})

let webgl: boolean | undefined
function supportsWebGL2() {
  if (webgl !== undefined) return webgl
  try {
    const probe = document.createElement('canvas').getContext('webgl2')
    probe?.getExtension('WEBGL_lose_context')?.loseContext()
    webgl = Boolean(probe)
    return webgl
  } catch {
    return false
  }
}

class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

// Keep the real icon in SSR and while the lazy chunk, decoder and model are loading.
export function LivingIcon({ fallback, label, className = 'h-16 w-16', children }: IconProps & { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(false)
  const [visible, setVisible] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const context = useMemo(() => ({
    visible, ready: () => setReady(true), failed: () => setFailed(true),
  }), [visible])

  useEffect(() => {
    if (!host.current || !window.IntersectionObserver || !window.WebAssembly) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: EventTarget & { saveData?: boolean } }
    let inView = false
    const update = () => {
      const allowed = decideLiving({
        reducedMotion: motion.matches,
        saveData: Boolean(nav.connection?.saveData),
        lowEnd: (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2,
        hasWebGL: true,
      })
      const active = allowed && inView && !document.hidden && supportsWebGL2()
      setVisible(active)
      if (active) setMounted(true)
      if (!allowed) {
        setMounted(false)
        setReady(false)
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      update()
    })
    observer.observe(host.current)
    motion.addEventListener('change', update)
    nav.connection?.addEventListener('change', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      motion.removeEventListener('change', update)
      nav.connection?.removeEventListener('change', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  return (
    <div ref={host} role="img" aria-label={label} className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
      {mounted && !failed ? (
        <SceneBoundary fallback={fallback}>
          {!ready && fallback}
          <div className="pointer-events-none absolute inset-0" aria-hidden>
            <SceneContext.Provider value={context}>{children}</SceneContext.Provider>
          </div>
        </SceneBoundary>
      ) : fallback}
    </div>
  )
}
