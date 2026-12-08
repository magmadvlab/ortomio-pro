'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows } from '@react-three/drei/core/ContactShadows'
import { Suspense, useContext, useEffect, useRef, type ReactNode } from 'react'
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three'
import { SceneContext } from './LivingIcon'
import { moonLightPosition } from './math'
import { preloadLivingModel, type LivingModel } from './useLivingModel'

let livingCanvasCount = 0

function FirstFrame({ ready }: { ready: () => void }) {
  const sent = useRef(false)
  useFrame(() => {
    if (!sent.current) {
      sent.current = true
      ready()
    }
  })
  return null
}

interface LivingCanvasProps {
  children: ReactNode
  model?: LivingModel
  field?: { top: string; horizon: string; light: number; moving: boolean }
  moonPhase?: number
  angle?: number
}

export function LivingCanvas({ children, model, moonPhase, angle = 0, field }: LivingCanvasProps) {
  const { visible, ready, failed } = useContext(SceneContext)
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return
    livingCanvasCount++
    if (livingCanvasCount > 6) console.warn('Interfaccia viva, troppi canvas WebGL nella pagina', livingCanvasCount)
    return () => { livingCanvasCount-- }
  }, [])

  const light = field?.light ?? 1
  const lunar = moonPhase !== undefined
  useEffect(() => {
    if (model) preloadLivingModel(model)
    if (model === 'rain-cloud') preloadLivingModel('water-drop')
  }, [model])

  return (
    <Canvas
      frameloop={!visible ? 'never' : lunar || model === 'cloud' || (field && !field.moving) ? 'demand' : 'always'}
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      orthographic={Boolean(field)}
      style={field && { background: `linear-gradient(${field.top}, ${field.horizon} 70%)` }}
      camera={field ? { position: [0, 0, 800], zoom: 1, near: 0.1, far: 2000 } : { position: [0, 0.88, 4.92], fov: 13.5 }}
      onCreated={({ gl }) => {
        gl.outputColorSpace = SRGBColorSpace
        gl.toneMapping = ACESFilmicToneMapping
        gl.domElement.addEventListener('webglcontextlost', failed, { once: true })
      }}
      aria-hidden
    >
      <hemisphereLight args={['#fffefa', '#ffc9a1', lunar ? 0.1 : 1.15 * light]} />
      <group rotation-x={lunar ? -Math.atan2(0.88, 4.92) : 0}>
        <directionalLight position={lunar ? moonLightPosition(moonPhase) : [-3, 4, 5]}
          color={lunar ? '#fff7df' : '#fff1db'} intensity={lunar ? 3.6 : 2.25 * light} />
      </group>
      <directionalLight position={[4, 1, 2]} color="#abd9ff" intensity={lunar ? 0.03 : 0.8 * light} />
      <directionalLight position={[1, 4, -4]} color="#fff4dd" intensity={lunar ? 0.08 : 1.8 * light} />
      <Suspense fallback={null}>
        <group rotation-y={angle}>{children}</group>
        {!field && <ContactShadows position={[0, -0.51, 0]} opacity={0.32} scale={1.3}
          frames={1} far={0.55} resolution={64} blur={3.5} smooth={false} color="#183535" />}
        <FirstFrame ready={ready} />
      </Suspense>
    </Canvas>
  )
}
