import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { growthPose } from '../../components/living/math'

const models = {
  'tomato-plant': ['Pot', 'Stem', 'Stem_Tip', 'Stake',
    ...Array.from({ length: 6 }, (_, i) => 'Leaf_' + i),
    ...['Fruit', 'Calyx', 'Flower'].flatMap(prefix => [0, 1, 2].map(i => prefix + '_' + i))],
  'water-drop': ['Drop', 'Glint'],
  sun: ['Sun', 'Rays'],
  moon: ['Moon'],
  cloud: ['Cloud'],
  'rain-cloud': ['Cloud'],
  'snow-cloud': ['Cloud', 'Snowflake'],
}

for (const [model, names] of Object.entries(models)) {
  test(model + ' is a compact, self-contained GLB with the expected mesh pivots', () => {
    const file = readFileSync('public/models/living/' + model + '.glb')
    assert.ok(file.length <= 60_000)
    assert.equal(file.toString('ascii', 0, 4), 'glTF')
    assert.equal(file.readUInt32LE(4), 2)
    assert.equal(file.readUInt32LE(8), file.length)
    const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)))
    assert.equal(gltf.buffers.length, 1)
    assert.equal(gltf.buffers[0].uri, undefined)
    assert.equal(gltf.images?.length ?? 0, 0)
    assert.ok(gltf.extensionsRequired.includes('KHR_draco_mesh_compression'))
    for (const name of names) {
      const node = gltf.nodes.find((entry: { name: string }) => entry.name === name)
      assert.ok(gltf.meshes[node?.mesh]?.primitives[0]?.attributes.COLOR_0 !== undefined, name)
    }
  })
}

test('the local decoder is present and accepts WebAssembly compilation', () => {
  assert.ok(WebAssembly.validate(new Uint8Array(readFileSync('public/draco/draco_decoder.wasm'))))
  assert.match(readFileSync('public/draco/draco_wasm_wrapper.js', 'utf8'), /DracoDecoderModule/)
})

test('the sprout develops branches in order, then flowers and ripening fruit', () => {
  assert.deepEqual(growthPose(NaN), growthPose(0))
  assert.deepEqual(growthPose(2), growthPose(1))
  assert.ok(growthPose(0.19).leaves.every(size => size === 0))
  const growing = growthPose(0.4)
  assert.ok(growing.leaves[0] > growing.leaves[1] && growing.leaves[5] === 0)
  assert.equal(growthPose(0.6).flowers, 0)
  assert.equal(growthPose(0.8).flowers, 1)
  assert.equal(growthPose(0.8).fruit, 0)
  assert.equal(growthPose(0.92).ripeness, 0)
  assert.equal(growthPose(1).ripeness, 1)
  for (let i = 0; i <= 100; i++) {
    const state = growthPose(i / 100)
    for (const value of [state.stem, ...state.leaves, state.flowers, state.fruit, state.ripeness]) {
      assert.ok(value >= 0 && value <= 1)
    }
  }
})
