import { useCallback } from 'react'
import { useGLTF } from '@react-three/drei/core/Gltf'
import type { Mesh, BufferGeometry, MeshStandardMaterial } from 'three'

export type LivingModel = 'tomato-plant' | 'water-drop' | 'sun' | 'cloud' | 'rain-cloud' | 'snow-cloud' | 'moon'
const url = (model: LivingModel) => '/models/living/' + model + '.glb'
const decoder = '/draco/'

export function preloadLivingModel(model: LivingModel) {
  useGLTF.preload(url(model), decoder, false)
}

// The cached geometry and materials are read-only and shared by every instance.
export function useLivingModel(model: LivingModel) {
  const { nodes } = useGLTF(url(model), decoder, false)
  return useCallback((name: string) => {
    const mesh = nodes[name] as Mesh<BufferGeometry, MeshStandardMaterial>
    if (!mesh?.isMesh) throw new Error('Modello incompleto: ' + model + '/' + name)
    return mesh
  }, [model, nodes])
}
