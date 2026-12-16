// The public /v1/models response has IDs but no input modalities.
// Only list chat models whose NVIDIA model cards document image input.
export const visionModels = [
  {id: 'mistralai/mistral-large-4-1t-a52b', label: 'Mistral Large 4'},
  {id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', label: 'Nemotron 3 Nano Omni'},
  {id: 'nvidia/nemotron-3.5-super-vl-120b-a12b', label: 'Nemotron 3.5 Super VL'},
]
export function isNvidiaId(value?: string) {
  return !!value && /^[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(value)
}
