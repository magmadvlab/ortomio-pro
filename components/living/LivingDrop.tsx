'use client'

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Vector2, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import { LivingCanvas } from './LivingCanvas'
import { clamp01 } from './math'

function Drop({ flow }: { flow: number }) {
  const body = useRef<Group>(null)
  const rings = useRef<Array<Mesh | null>>([])
  const profile = useMemo(() => {
    const pts: Vector2[] = []
    for (let i = 0; i <= 24; i++) {
      const t = i / 24
      const r = Math.sin(Math.PI * Math.pow(t, 0.62)) * 0.5 * (1 - t * 0.12)
      pts.push(new Vector2(Math.max(0.0001, r), -0.55 + t * 1.25))
    }
    return pts
  }, [])
  const speed = 0.35 + clamp01(flow) * 0.9

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed
    if (body.current) {
      const squash = 1 + Math.sin(t * 5) * 0.035
      body.current.scale.set(1 / squash, squash, 1 / squash)
      body.current.position.y = 0.18 + Math.sin(t * 2.4) * 0.04
    }
    rings.current.forEach((ring, i) => {
      if (!ring) return
      const phase = (t * 0.7 + i / 2) % 1
      ring.scale.setScalar(0.35 + phase * 1.1)
      ;(ring.material as MeshStandardMaterial).opacity = (1 - phase) * 0.55
    })
  })

  return (
    <group>
      <group ref={body}>
        <mesh>
          <latheGeometry args={[profile, 32]} />
          <meshStandardMaterial color="#2b8fd6" roughness={0.12} metalness={0.15} emissive="#14558a" emissiveIntensity={0.35} />
        </mesh>
      </group>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(el) => { rings.current[i] = el }} position={[0, -0.78, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.5, 0.018, 8, 40]} />
          <meshStandardMaterial color="#6cb8ee" transparent opacity={0.5} />
        </mesh>
      ))}
    </group>
  )
}

export interface LivingDropProps {
  /** 0 = idle, 1 = full flow. Drives ripple speed. */
  flow?: number
  fallback: React.ReactNode
  label: string
  className?: string
}

export default function LivingDrop({ flow = 0.4, fallback, label, className }: LivingDropProps) {
  return (
    <LivingCanvas fallback={fallback} label={label} className={className} fov={32}>
      <Drop flow={flow} />
    </LivingCanvas>
  )
}
