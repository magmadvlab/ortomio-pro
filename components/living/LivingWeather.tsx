'use client'

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Object3D, type Group, type InstancedMesh } from 'three'
import { LivingCanvas } from './LivingCanvas'
import { moonLightPosition, type WeatherScene } from './math'

const SUN = '#f2b134'
const CLOUD = '#eef3f2'

function Sun() {
  const rays = useRef<Group>(null)
  useFrame((_, dt) => { if (rays.current) rays.current.rotation.z += dt * 0.35 })
  return (
    <group>
      <mesh>
        <icosahedronGeometry args={[0.55, 3]} />
        <meshStandardMaterial color={SUN} emissive="#f29a1b" emissiveIntensity={1.1} roughness={0.5} />
      </mesh>
      <group ref={rays}>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0]} rotation={[0, 0, a]}>
              <boxGeometry args={[i % 2 ? 0.2 : 0.32, 0.07, 0.07]} />
              <meshStandardMaterial color={SUN} emissive="#f29a1b" emissiveIntensity={0.8} />
            </mesh>
          )
        })}
      </group>
    </group>
  )
}

const PUFFS: Array<[number, number, number, number]> = [[-0.55, -0.05, 0, 0.36], [0, 0.12, 0.05, 0.5], [0.55, -0.04, 0, 0.37], [0.12, -0.14, 0.25, 0.34]]

function Cloud({ dark = false, y = 0 }: { dark?: boolean; y?: number }) {
  const group = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!group.current) return
    const t = clock.elapsedTime
    group.current.position.y = y + Math.sin(t * 0.9) * 0.05
    group.current.position.x = Math.sin(t * 0.5) * 0.06
  })
  return (
    <group ref={group} position={[0, y, 0]}>
      {PUFFS.map(([x, py, z, r], i) => (
        <mesh key={i} position={[x, py, z]}>
          <icosahedronGeometry args={[r, 3]} />
          <meshStandardMaterial color={dark ? '#9fb0ad' : CLOUD} roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}

/** Deterministic pseudo-random in [0,1) so the field is stable across renders. */
const seeded = (i: number, salt: number) => { const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return s - Math.floor(s) }

function Falling({ kind }: { kind: 'rain' | 'snow' }) {
  const mesh = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const count = kind === 'rain' ? 26 : 22
  const seeds = useMemo(() => Array.from({ length: count }, (_, i) => ({ x: (seeded(i, 1) - 0.5) * 1.7, phase: seeded(i, 2), speed: 0.6 + seeded(i, 3) * 0.8 })), [count])
  useFrame(({ clock }) => {
    const m = mesh.current
    if (!m) return
    const t = clock.elapsedTime
    seeds.forEach((s, i) => {
      const fall = (t * s.speed * (kind === 'rain' ? 1.4 : 0.45) + s.phase) % 1
      const sway = kind === 'snow' ? Math.sin(t * 1.2 + i) * 0.08 : 0
      dummy.position.set(s.x + sway, 0.55 - fall * 1.5, 0.3)
      dummy.rotation.z = kind === 'rain' ? 0.12 : 0
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]}>
      {kind === 'rain' ? <capsuleGeometry args={[0.025, 0.16, 2, 6]} /> : <icosahedronGeometry args={[0.045, 1]} />}
      <meshStandardMaterial color={kind === 'rain' ? '#3b8fd0' : '#ffffff'} emissive={kind === 'rain' ? '#1d5f99' : '#cfe3ee'} emissiveIntensity={0.5} />
    </instancedMesh>
  )
}

function Moon({ phase }: { phase: number }) {
  const body = useRef<Group>(null)
  useFrame((_, dt) => { if (body.current) body.current.rotation.y += dt * 0.12 })
  return (
    <group>
      <ambientLight intensity={-0.75} />
      <directionalLight position={moonLightPosition(phase)} intensity={3.2} color="#fff6dc" />
      <group ref={body}>
        <mesh>
          <icosahedronGeometry args={[0.78, 3]} />
          <meshStandardMaterial color="#e9e4d4" roughness={1} flatShading />
        </mesh>
      </group>
    </group>
  )
}

export interface LivingWeatherProps {
  scene: WeatherScene
  /** 0 = new moon, 0.5 = full. Only used when scene === 'moon'. */
  moonPhase?: number
  fallback: React.ReactNode
  label: string
  className?: string
}

export default function LivingWeather({ scene, moonPhase = 0.5, fallback, label, className }: LivingWeatherProps) {
  return (
    <LivingCanvas fallback={fallback} label={label} className={className}>
      {scene === 'sun' && <Sun />}
      {scene === 'moon' && <Moon phase={moonPhase} />}
      {scene === 'cloud' && <Cloud />}
      {scene === 'rain' && (<><Cloud dark y={0.55} /><Falling kind="rain" /></>)}
      {scene === 'snow' && (<><Cloud dark y={0.55} /><Falling kind="snow" /></>)}
    </LivingCanvas>
  )
}
