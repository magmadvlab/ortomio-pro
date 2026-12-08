'use client'

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three'
import { LivingCanvas } from './LivingCanvas'
import type { IconProps } from './LivingIcon'
import { clamp01 } from './math'
import { useLivingModel } from './useLivingModel'

function Drop({ flow }: { flow: number }) {
  const part = useLivingModel('water-drop')
  const drop = useRef<Group>(null)
  const rings = useRef<Array<Mesh<RingGeometry, MeshBasicMaterial> | null>>([])
  const phase = useRef(0)
  useFrame((_, dt) => {
    phase.current = (phase.current + Math.min(dt, 0.06) * (0.22 + 0.56 * flow)) % 1
    const t = phase.current
    if (drop.current) {
      // Gravity on the way down, then a short damped recovery from contact.
      const height = t < 0.7 ? 1 - (t / 0.7) ** 2 : 1 - ((1 - t) / 0.3) ** 3
      drop.current.position.y = -0.44 + height * 0.18
      drop.current.scale.y = 0.76 - 0.095 * Math.exp(-(((t - 0.71) / 0.07) ** 2))
    }
    rings.current.forEach((ring, i) => {
      if (!ring) return
      const age = (t + 0.3 - i * 0.18) % 1
      ring.scale.setScalar(0.1 + age * 0.37)
      ring.material.opacity = (1 - age) * 0.84
    })
  })

  const glint = part('Glint')
  return (
    <>
      <group ref={drop} scale={0.76} position-y={-0.26}>
        <mesh geometry={part('Drop').geometry}>
          <meshPhysicalMaterial vertexColors transmission={0.09} thickness={0.22}
            roughness={0.14} clearcoat={0.55} ior={1.33} />
        </mesh>
        <mesh geometry={glint.geometry} material={glint.material} />
      </group>
      {[0, 1].map(i => (
        <mesh key={i} position-y={-0.45} rotation-x={-1.42} ref={mesh => { rings.current[i] = mesh as Mesh<RingGeometry, MeshBasicMaterial> | null }}>
          <ringGeometry args={[0.91, 1, 40]} />
          <meshBasicMaterial color="#278edd" transparent depthWrite={false} />
        </mesh>
      ))}
    </>
  )
}

export interface LivingDropProps extends IconProps {
  flow?: number
  angle?: number
}

export default function LivingDrop({ flow = 0.4, angle }: LivingDropProps) {
  return <LivingCanvas model="water-drop" angle={angle}><Drop flow={clamp01(flow)} /></LivingCanvas>
}
