'use client'

import { Canvas } from '@react-three/fiber'
import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { decideLiving, type LivingEnv } from './math'

function detectEnv(): LivingEnv {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }
  let hasWebGL = false
  try {
    const probe = document.createElement('canvas')
    hasWebGL = Boolean(probe.getContext('webgl2') || probe.getContext('webgl'))
  } catch { /* no WebGL */ }
  return {
    hasWebGL,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    saveData: Boolean(nav.connection?.saveData),
    lowEnd: (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2,
  }
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

interface LivingCanvasProps {
  /** Flat icon shown on unsupported devices, reduced motion, before mount, or on any 3D failure. */
  fallback: ReactNode
  /** Accessible name: the canvas itself is decorative. */
  label: string
  className?: string
  fov?: number
  children: ReactNode
}

/**
 * One small transparent WebGL view. Renders only while on screen and only on devices
 * that can afford it; everything else gets the flat fallback, so the UI never depends on 3D.
 */
export function LivingCanvas({ fallback, label, className = 'h-16 w-16', fov = 30, children }: LivingCanvasProps) {
  const host = useRef<HTMLDivElement>(null)
  const [enabled, setEnabled] = useState(false)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    setEnabled(decideLiving(detectEnv()))
  }, [])

  useEffect(() => {
    const node = host.current
    if (!node || !enabled) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.01 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [enabled])

  return (
    <div ref={host} role="img" aria-label={label} className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
      {enabled ? (
        <SceneBoundary fallback={fallback}>
          <Canvas
            frameloop={visible ? 'always' : 'never'}
            dpr={[1, 2]}
            gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
            camera={{ position: [0, 0, 5], fov }}
            onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', () => setEnabled(false))}
            aria-hidden
          >
            <ambientLight intensity={0.9} />
            <directionalLight position={[2, 3, 4]} intensity={1.6} />
            {children}
          </Canvas>
        </SceneBoundary>
      ) : fallback}
    </div>
  )
}
