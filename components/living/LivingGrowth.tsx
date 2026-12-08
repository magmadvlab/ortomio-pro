'use client'

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { Color, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import { LivingCanvas } from './LivingCanvas'
import { clamp01 } from './math'

/** Tomato plant: staked stem, compound (pinnate) leaves in a spiral, yellow flowers, trusses ripening green→red. */
const LEAVES = [
  { at: 0.1, frac: 0.2 }, { at: 0.2, frac: 0.36 }, { at: 0.32, frac: 0.52 },
  { at: 0.44, frac: 0.68 }, { at: 0.56, frac: 0.84 },
]
const TRUSSES = [{ at: 0.74, frac: 0.5 }, { at: 0.8, frac: 0.82 }]
const FLOWER_FRACS = [0.62, 0.88]
const TOMATOES: Array<[number, number, number, number]> = [[0.11, -0.02, 0, 0.085], [0.22, -0.09, 0.06, 0.075], [0.15, -0.17, -0.05, 0.08]]
const LEAFLETS: Array<[number, number, number, number]> = [
  [0.1, 0.0, 0.06, 0.5], [0.1, 0.0, -0.06, -0.5], [0.22, 0.0, 0.055, 0.5], [0.22, 0.0, -0.055, -0.5], [0.36, 0.0, 0, 0],
]
const GREEN = new Color('#6fae3a')
const RED = new Color('#d6452d')
const ease = (n: number) => n * n * (3 - 2 * n)
const BASE = 0.1

function Plant({ progress }: { progress: number }) {
  const target = clamp01(progress)
  const current = useRef(0)
  const root = useRef<Group>(null)
  const stem = useRef<Mesh>(null)
  const stake = useRef<Mesh>(null)
  const leaves = useRef<Array<Group | null>>([])
  const trusses = useRef<Array<Group | null>>([])
  const flowers = useRef<Array<Group | null>>([])
  const tomatoMaterials = useRef<Array<MeshStandardMaterial | null>>([])

  useFrame(({ clock }, dt) => {
    current.current += (target - current.current) * (1 - Math.exp(-dt * 3))
    const p = current.current
    const height = 0.08 + p * 1.15
    if (stem.current) {
      stem.current.scale.y = Math.max(0.001, height)
      stem.current.position.y = BASE + height / 2
    }
    if (stake.current) stake.current.scale.y = ease(clamp01((p - 0.28) / 0.15)) + 0.0001
    LEAVES.forEach((leaf, i) => {
      const g = leaves.current[i]
      if (!g) return
      g.position.y = BASE + height * leaf.frac
      g.scale.setScalar(ease(clamp01((p - leaf.at) / 0.18)) * 0.95 + 0.0001)
    })
    FLOWER_FRACS.forEach((frac, i) => {
      const g = flowers.current[i]
      if (!g) return
      g.position.y = BASE + height * frac
      g.scale.setScalar(ease(clamp01((p - 0.6) / 0.12)) * (1 - ease(clamp01((p - 0.8) / 0.1))) + 0.0001)
    })
    TRUSSES.forEach((truss, i) => {
      const g = trusses.current[i]
      if (!g) return
      g.position.y = BASE + height * truss.frac
      g.scale.setScalar(ease(clamp01((p - truss.at) / 0.12)) + 0.0001)
    })
    const ripeness = clamp01((p - 0.82) / 0.16)
    tomatoMaterials.current.forEach((m) => m?.color.lerpColors(GREEN, RED, ripeness))
    if (root.current) root.current.rotation.z = Math.sin(clock.elapsedTime * 1.1) * 0.03 * (0.3 + p)
  })

  return (
    <group position={[0, -0.72, 0]} scale={1.15}>
      <mesh position={[0, 0.02, 0]} scale={[1, 0.28, 1]}>
        <sphereGeometry args={[0.62, 24, 12]} />
        <meshStandardMaterial color="#a67c52" roughness={1} />
      </mesh>
      <mesh ref={stake} position={[-0.1, 0.8, -0.04]} scale={[1, 0.0001, 1]}>
        <cylinderGeometry args={[0.012, 0.014, 1.6, 6]} />
        <meshStandardMaterial color="#b89a6a" roughness={0.9} />
      </mesh>
      <group ref={root}>
        <mesh ref={stem}>
          <cylinderGeometry args={[0.04, 0.06, 1, 10]} />
          <meshStandardMaterial color="#4f9a45" roughness={0.8} />
        </mesh>
        {LEAVES.map((_, i) => (
          <group key={i} rotation={[0, i * 2.4, 0]} ref={(el) => { leaves.current[i] = el }}>
            <group rotation={[0, 0, 0.55]}>
              <mesh position={[0.2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.009, 0.014, 0.42, 5]} />
                <meshStandardMaterial color="#5a9e4a" />
              </mesh>
              {LEAFLETS.map(([x, y, z, ry], j) => (
                <mesh key={j} position={[x, y, z]} rotation={[0, ry, -0.12]} scale={[j === 4 ? 0.13 : 0.1, 0.022, j === 4 ? 0.08 : 0.06]}>
                  <sphereGeometry args={[1, 7, 5]} />
                  <meshStandardMaterial color={i % 2 ? '#2f8a45' : '#3d9a4e'} roughness={0.7} flatShading />
                </mesh>
              ))}
            </group>
          </group>
        ))}
        {FLOWER_FRACS.map((_, i) => (
          <group key={i} position={[0.07, 0, 0.05]} ref={(el) => { flowers.current[i] = el }}>
            {[0, 1, 2, 3, 4].map((k) => (
              <mesh key={k} position={[Math.cos((k / 5) * Math.PI * 2) * 0.045, Math.sin((k / 5) * Math.PI * 2) * 0.045, 0]} scale={[1, 1.5, 0.5]}>
                <sphereGeometry args={[0.022, 6, 4]} />
                <meshStandardMaterial color="#f5c518" emissive="#c99a00" emissiveIntensity={0.4} />
              </mesh>
            ))}
          </group>
        ))}
        {TRUSSES.map((_, i) => (
          <group key={i} rotation={[0, i * 3.1 + 0.5, 0]} ref={(el) => { trusses.current[i] = el }}>
            {TOMATOES.map(([x, y, z, r], j) => (
              <group key={j} position={[x, y, z]}>
                <mesh scale={[1, 0.88, 1]}>
                  <sphereGeometry args={[r, 20, 14]} />
                  <meshStandardMaterial ref={(el) => { tomatoMaterials.current[i * 3 + j] = el }} color="#6fae3a" roughness={0.3} />
                </mesh>
                <mesh position={[0, r * 0.82, 0]} scale={[1, 0.35, 1]}>
                  <coneGeometry args={[r * 0.55, r * 0.5, 5]} />
                  <meshStandardMaterial color="#2f7d32" />
                </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>
    </group>
  )
}

export interface LivingGrowthProps {
  /** 0 (seed) → 1 (ripe fruit). */
  progress: number
  fallback: React.ReactNode
  label: string
  className?: string
}

export default function LivingGrowth({ progress, fallback, label, className }: LivingGrowthProps) {
  return (
    <LivingCanvas fallback={fallback} label={label} className={className} fov={26}>
      <Plant progress={progress} />
    </LivingCanvas>
  )
}
