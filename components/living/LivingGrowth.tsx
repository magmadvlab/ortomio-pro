'use client'

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { Color, type Group } from 'three'
import { LivingCanvas } from './LivingCanvas'
import type { IconProps } from './LivingIcon'
import { growthPose } from './math'
import { useLivingModel } from './useLivingModel'

function Plant({ progress }: { progress: number }) {
  const part = useLivingModel('tomato-plant')
  const plant = useRef<Group>(null)
  const pose = growthPose(progress)
  const pot = part('Pot')
  const stem = part('Stem')
  const tip = part('Stem_Tip')
  const stake = part('Stake')
  const skin = new Color('#89bb39').lerp(new Color('#ff2813'), pose.ripeness)
  useFrame(({ clock }) => {
    if (plant.current) plant.current.rotation.z = Math.sin(clock.elapsedTime * 1.35) * 0.035
  })

  // Only the stem elongates. Branch pivots follow their attachment points.
  return (
    <group position-y={-0.5} rotation-y={-0.12}>
      <mesh geometry={pot.geometry} material={pot.material} />
      <group ref={plant} position={stem.position}>
        <mesh geometry={stem.geometry} material={stem.material} scale-y={pose.stem} scale-x={0.65 + 0.35 * pose.stem} />
        <mesh geometry={tip.geometry} material={tip.material}
          position={[tip.position.x * (0.65 + 0.35 * pose.stem), (tip.position.y - stem.position.y) * pose.stem, 0]}
          scale={1.42 - 0.53 * pose.stem} />
        {pose.leaves[0] > 0 && <mesh geometry={stake.geometry} material={stake.material}
          scale-y={pose.stem * pose.leaves[0]} />}
        {pose.leaves.map((size, index) => {
          if (!size) return null
          const leaf = part('Leaf_' + index)
          const { x, y, z } = leaf.position
          return <mesh key={index} geometry={leaf.geometry} material={leaf.material}
            position={[x * (0.65 + 0.35 * pose.stem), (y - stem.position.y) * pose.stem, z]} scale={size}
            rotation-z={(index % 2 ? 1 : -1) * (1 - size) * 0.7} />
        })}
        <group position-y={-stem.position.y}>
          {[0, 1, 2].map(index => {
            const flower = part('Flower_' + index)
            const fruit = part('Fruit_' + index)
            const calyx = part('Calyx_' + index)
            return (
              <group key={index}>
                {pose.flowers > 0 && <mesh geometry={flower.geometry} material={flower.material}
                  position={flower.position} scale={pose.flowers} />}
                {pose.fruit > 0 && <group position={fruit.position} scale={pose.fruit}>
                  <mesh geometry={fruit.geometry}>
                    <meshStandardMaterial color={skin} vertexColors roughness={0.31} />
                  </mesh>
                  <mesh geometry={calyx.geometry} material={calyx.material} />
                </group>}
              </group>
            )
          })}
        </group>
      </group>
    </group>
  )
}

export interface LivingGrowthProps extends IconProps {
  progress: number
  angle?: number
}

export default function LivingGrowth({ progress, angle }: LivingGrowthProps) {
  return <LivingCanvas model="tomato-plant" angle={angle}><Plant progress={progress} /></LivingCanvas>
}
