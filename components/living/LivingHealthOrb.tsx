'use client'

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Mesh } from 'three'
import { LivingCanvas } from './LivingCanvas'
import { healthTone } from './math'

const tones = {
  ok: { color: '#1b7a6b', hz: 0.26 },
  attenzione: { color: '#d9962b', hz: 0.58 },
  critico: { color: '#c0392b', hz: 1.05 },
}

function Orb({ score }: { score: number }) {
  const mesh = useRef<Mesh>(null)
  const { color, hz } = tones[healthTone(score)]
  useFrame(({ clock }) => {
    mesh.current?.scale.setScalar(1 + 0.046 * Math.sin(clock.elapsedTime * 2 * Math.PI * hz))
  })
  return (
    <mesh ref={mesh}>
      <sphereGeometry args={[0.41, 32, 24]} />
      <meshPhysicalMaterial color={color} roughness={0.37} clearcoat={0.65} />
    </mesh>
  )
}

export default function LivingHealthOrb({ score }: { score: number }) {
  return <LivingCanvas><Orb score={score} /></LivingCanvas>
}
