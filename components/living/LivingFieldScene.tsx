'use client'

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Color, Object3D, type Group, type InstancedMesh } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clamp01, seasonTint, skyForHour, type Season, type WeatherScene } from './math'
import { LivingCanvas } from './LivingCanvas'
import { useLivingModel } from './useLivingModel'

export interface LivingFieldProps {
  hour?: number
  season?: Season
  weather?: WeatherScene | null
  plantCount?: number
  avgProgress?: number | null
}

type Sky = ReturnType<typeof skyForHour>
const rows = [-0.28, -0.55, -0.87]

function Plants({ width, count, progress }: { width: number; count: number; progress: number | null }) {
  const part = useLivingModel('tomato-plant')
  const stem = part('Stem')
  const leafCount = progress === null ? 2 : 2 + Math.floor(4 * progress)
  // Reuse the authored mesh pivots. A single instanced draw covers every plant.
  const geometry = useMemo(() => {
    const pieces = ['Stem', 'Stem_Tip', ...Array.from({ length: leafCount }, (_, i) => 'Leaf_' + i)]
      .map(name => {
        const node = part(name)
        return node.geometry.clone().translate(node.position.x, node.position.y - stem.position.y, node.position.z)
      })
    const merged = mergeGeometries(pieces)
    pieces.forEach(piece => piece.dispose())
    return merged
  }, [leafCount, part, stem])
  useEffect(() => () => geometry.dispose(), [geometry])
  const plants = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const obj = new Object3D()
    for (let i = 0; i < count; i++) {
      const row = (i + 1) % 3
      const x = ((i + 0.5) / count - 0.5) * width * 0.94
      obj.position.set(x, rows[row] + 0.025, row + 0.25)
      obj.rotation.y = Math.sin(i * 42) * 0.47
      obj.rotation.z = Math.cos(i * 3.5) * 0.08
      obj.scale.setScalar((0.55 + (progress ?? 0) * 0.6) * (0.77 + row * 0.13))
      obj.updateMatrix()
      plants.current?.setMatrixAt(i, obj.matrix)
    }
    if (plants.current) plants.current.instanceMatrix.needsUpdate = true
  }, [width, count, progress, geometry])
  return <instancedMesh ref={plants} args={[geometry, undefined, count]} frustumCulled={false}>
    <meshStandardMaterial vertexColors roughness={0.75} side={2} />
  </instancedMesh>
}

function Clouds({ width, rainy }: { width: number; rainy: boolean }) {
  const cloud = useLivingModel(rainy ? 'rain-cloud' : 'cloud')('Cloud')
  return <group>
    {[-0.34, 0.03, 0.31].map((at, i) => <mesh key={at} geometry={cloud.geometry} material={cloud.material}
      position={[width * at, 0.39 + 0.12 * (i % 2), -4]} scale={0.68 + i * 0.13} />)}
  </group>
}

function Precipitation({ width, snow }: { width: number; snow: boolean }) {
  const particles = useRef<InstancedMesh>(null)
  const object = useMemo(() => new Object3D(), [])
  const count = Math.ceil(width * 9)
  useFrame(({ clock }) => {
    if (!particles.current) return
    const time = clock.elapsedTime
    for (let i = 0; i < count; i++) {
      const t = (time * (snow ? 0.27 : 0.95) * (0.86 + (i % 7) / 20) + i * 0.453) % 1
      const x = ((i * 0.618034) % 1 - 0.5) * width
      object.position.set(x + (snow ? 0.08 * Math.cos(i + time) : 0.18 - t * 0.35), 1.06 - t * 2.16, 3.5)
      object.rotation.z = snow ? 0 : -0.17
      object.scale.set(0.012, snow ? 0.012 : 0.067, 0.01)
      object.updateMatrix()
      particles.current.setMatrixAt(i, object.matrix)
    }
    particles.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={particles} args={[undefined, undefined, count]} frustumCulled={false}>
    <sphereGeometry args={[1, 6, 4]} />
    <meshBasicMaterial color={snow ? '#ffffff' : '#cdeeff'} transparent opacity={snow ? 0.95 : 0.8} />
  </instancedMesh>
}

function Luminary({ sky }: { sky: Sky }) {
  const part = useLivingModel(sky.isNight ? 'moon' : 'sun')
  const disk = part(sky.isNight ? 'Moon' : 'Sun')
  const rays = !sky.isNight && part('Rays')
  return <group scale={sky.isNight ? 0.33 : 0.44}>
    <mesh geometry={disk.geometry}><meshBasicMaterial vertexColors /></mesh>
    {rays && <mesh geometry={rays.geometry}><meshBasicMaterial vertexColors /></mesh>}
  </group>
}

function Landscape({ sky, season, weather, count, progress }: {
  sky: Sky; season: Season; weather: WeatherScene | null; count: number; progress: number | null
}) {
  const { size, gl, invalidate } = useThree()
  const width = 2 * size.width / size.height
  const colors = seasonTint(season)
  const group = useRef<Group>(null)
  const offset = useRef(0)
  useEffect(() => {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const track = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const rect = gl.domElement.getBoundingClientRect()
      offset.current = event.clientY < rect.top || event.clientY > rect.bottom ? 0 :
        (clamp01((event.clientX - rect.left) / rect.width) - 0.5) * 0.14
      invalidate()
    }
    window.addEventListener('pointermove', track, { passive: true })
    return () => window.removeEventListener('pointermove', track)
  }, [gl, invalidate])
  useFrame((_, dt) => {
    if (!group.current) return
    const delta = offset.current - group.current.position.x
    if (Math.abs(delta) > 0.0005) {
      group.current.position.x += delta * (1 - Math.exp(-Math.min(dt, 0.04) * 5))
      invalidate()
    }
  })
  const wet = weather === 'rain' || weather === 'snow'
  return <group scale={size.height / 2}>
    {(weather === 'sun' || weather === 'moon') && <group position={[sky.sunX * width / 2, sky.sunY, -5]}>
      <Luminary sky={sky} />
    </group>}
    {(wet || weather === 'cloud') && <Clouds width={width} rainy={weather === 'rain'} />}
    {[-0.48, -0.13, 0.28, 0.52].map((x, i) => (
      <mesh key={x} position={[x * width, -0.55 + Math.cos(i * 2) * 0.08, -3 + i * 0.23]} scale={[width * 0.37, 0.85 - i * 0.04, 0.16]}>
        <sphereGeometry args={[1, 40, 16]} />
        <meshStandardMaterial color={new Color(colors.hills).lerp(new Color(sky.horizon), 0.36 - i * 0.1)} />
      </mesh>
    ))}
    <group ref={group}>
      {[-0.44, -0.405, -0.37, 0.33, 0.37].map((x, i) => (
        <group key={x} position={[x * width, -0.14, -1.3]} scale={0.8 + (i % 3) * 0.17}>
          <mesh position-y={0.13}><cylinderGeometry args={[0.02, 0.025, 0.3, 6]} /><meshStandardMaterial color="#765238" /></mesh>
          <mesh scale={[0.09, 0.29, 0.09]} position-y={0.32}><sphereGeometry args={[1, 10, 10]} /><meshStandardMaterial color="#295f49" /></mesh>
        </group>
      ))}
      <mesh position={[0, -0.58, -0.8]}><boxGeometry args={[width + 1, 1.08, 0.2]} /><meshStandardMaterial color={colors.soil} /></mesh>
      {rows.map((y, i) => <group key={y} position={[0, y, i]}>
        <mesh scale={[width * 0.86, 0.13 + i * 0.023, 0.16]}>
          <sphereGeometry args={[1, 48, 12]} />
          <meshStandardMaterial color={new Color(colors.soil).multiplyScalar(0.79 + i * 0.09)} />
        </mesh>
        <mesh position-y={0.115} scale={[width * 0.83, 0.049, 0.06]}>
          <sphereGeometry args={[1, 40, 8]} />
          <meshStandardMaterial color={colors.leaves} />
        </mesh>
      </group>)}
      {Array.from({ length: count }, (_, i) => {
        const row = (i + 1) % 3
        return <mesh key={i} position={[(i + 0.5 - count / 2) * width * 0.94 / count, rows[row] + 0.024, row + 0.19]}
          scale={[0.2, 0.038, 0.016]}>
          <sphereGeometry args={[1, 16, 6]} />
          <meshBasicMaterial color="#361f19" transparent opacity={0.37} depthWrite={false} />
        </mesh>
      })}
      {count > 0 && <Plants width={width} count={count} progress={progress} />}
    </group>
    {wet && <Precipitation width={width} snow={weather === 'snow'} />}
  </group>
}

export default function LivingFieldScene({ hour = 12, season = 'estate', weather = 'sun', plantCount = 5, avgProgress = 0.5 }: LivingFieldProps) {
  const sky = skyForHour(hour, season)
  if (weather && ['rain', 'snow', 'cloud'].includes(weather) && !sky.isNight) {
    sky.top = '#7790a7'
    sky.horizon = '#d1e4ee'
    sky.light *= 0.8
  }
  const count = plantCount > 0 ? Math.max(3, Math.min(7, Math.round(plantCount))) : 0
  return <LivingCanvas field={{ ...sky, moving: weather === 'rain' || weather === 'snow' }}>
    <Landscape sky={sky} season={season} weather={weather} count={count}
      progress={avgProgress === null ? null : clamp01(avgProgress)} />
  </LivingCanvas>
}
