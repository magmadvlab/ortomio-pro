'use client'

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Float32BufferAttribute, Object3D, RingGeometry, type InstancedMesh, type Mesh } from 'three'
import { LivingCanvas } from './LivingCanvas'
import type { IconProps } from './LivingIcon'
import type { WeatherScene } from './math'
import { useLivingModel, type LivingModel } from './useLivingModel'

const models = { sun: 'sun', moon: 'moon', cloud: 'cloud', rain: 'rain-cloud', snow: 'snow-cloud' } as const

function Sun() {
  const part = useLivingModel('sun')
  const rays = useRef<Mesh>(null)
  const corona = useMemo(() => {
    const ring = new RingGeometry(0.28, 0.46, 48)
    const rgba: number[] = []
    for (let i = 0; i < ring.attributes.position.count; i++) {
      rgba.push(1, 0.56, 0.06, i < 49 ? 0.42 : 0)
    }
    return ring.setAttribute('color', new Float32BufferAttribute(rgba, 4))
  }, [])
  useEffect(() => () => corona.dispose(), [corona])
  useFrame(({ clock }) => {
    if (rays.current) rays.current.scale.setScalar(1 + 0.038 * Math.sin(clock.elapsedTime * 1.65))
  })
  return (
    <>
      <mesh geometry={corona} position-z={-0.045}>
        <meshBasicMaterial vertexColors transparent depthWrite={false} />
      </mesh>
      <mesh geometry={part('Sun').geometry}>
        <meshStandardMaterial vertexColors emissive="#f97b03" emissiveIntensity={0.31} roughness={0.47} />
      </mesh>
      <mesh ref={rays} geometry={part('Rays').geometry} material={part('Rays').material} />
    </>
  )
}

function Moon() {
  const moon = useLivingModel('moon')('Moon')
  return <mesh geometry={moon.geometry} material={moon.material} scale={0.87} />
}

const offsets = [0.06, 0.71, 0.29, 0.86, 0.44, 0.19]

function Precipitation({ snow }: { snow: boolean }) {
  const particle = useLivingModel(snow ? 'snow-cloud' : 'water-drop')(snow ? 'Snowflake' : 'Drop')
  const instances = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const count = snow ? 4 : offsets.length
  useFrame(({ clock }) => {
    if (!instances.current) return
    for (let i = 0; i < count; i++) {
      const t = (clock.elapsedTime * (snow ? 0.45 : 1.16) * (1 + offsets[(i + 2) % offsets.length] * 0.19) + offsets[i]) % 1
      const x = (i / (count - 1) - 0.5) * 0.62
      const fade = Math.min(1, (1 - t) * 5, t * 9)
      dummy.position.set(x + (snow ? Math.sin(t * 5 + i) * 0.04 : 0.044 - t * 0.087), -0.03 - 0.47 * t, 0)
      dummy.rotation.set(0, 0, snow ? t * 1.25 + i : -0.2)
      if (snow) dummy.scale.setScalar(0.081 * fade)
      else dummy.scale.set(0.12 * fade, 0.146 * fade, 0.12 * fade)
      dummy.updateMatrix()
      instances.current.setMatrixAt(i, dummy.matrix)
    }
    instances.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={instances} args={[particle.geometry, undefined, count]} frustumCulled={false}>
      <meshStandardMaterial color={snow ? '#65bde9' : '#1283ea'} emissive={snow ? '#165893' : '#0644ab'}
        emissiveIntensity={0.38} roughness={0.48} />
    </instancedMesh>
  )
}

function Cloud({ model }: { model: LivingModel }) {
  const cloud = useLivingModel(model)('Cloud')
  const wet = model !== 'cloud'
  return (
    <>
      <mesh geometry={cloud.geometry} material={cloud.material} position-y={wet ? -0.039 : -0.3}
        scale={wet ? 0.91 : 1} />
      {wet && <Precipitation snow={model === 'snow-cloud'} />}
    </>
  )
}

export interface LivingWeatherProps extends IconProps {
  scene: WeatherScene
  moonPhase?: number
  angle?: number
}

export default function LivingWeather({ scene, moonPhase = 0.5, angle }: LivingWeatherProps) {
  const model = models[scene]
  return (
    <LivingCanvas model={model} angle={angle} moonPhase={scene === 'moon' ? moonPhase : undefined}>
      {scene === 'sun' ? <Sun /> : scene === 'moon' ? <Moon /> : <Cloud model={model} />}
    </LivingCanvas>
  )
}
