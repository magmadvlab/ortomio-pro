'use client'

import Image from 'next/image'
import { useContext, useEffect, useRef } from 'react'
import { LivingIcon, SceneContext } from './LivingIcon'

// The sidebar is present on every route. Keep its leaf independent of the 3D bundle.
function Leaf() {
  const { visible, ready } = useContext(SceneContext)
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const sway = ref.current.animate([
      { transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' },
    ], { duration: 2600, direction: 'alternate', easing: 'ease-in-out', iterations: Infinity })
    if (!visible) sway.pause()
    ready()
    return () => sway.cancel()
  }, [visible, ready])
  return (
    <svg ref={ref} width="40" height="40" viewBox="0 0 40 40" className="origin-[50%_90%] text-[#10756e]" fill="currentColor">
      <path d="M19 3C10 10 5 18 8 26c2 6 9 6 9 11h2V3Z" />
      <path d="M12 17q1 7 7 11m-4-16q0 3 4 7" fill="none" stroke="white" strokeWidth="1.5" />
      <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 6c0-5 7-3 7 2q6 2 4 9 5 6-1 10-1 6-7 5-3 0-3-4Z" />
        <path d="m22 24 7-7v-4m-7 4 3-3v-4m0 17 4-4h2" />
      </g>
      <circle cx="25" cy="10" r="1.6" /><circle cx="29" cy="13" r="1.6" /><circle cx="31" cy="23" r="1.6" />
    </svg>
  )
}

export function LivingMark() {
  return (
    <LivingIcon label="OrtoMio" className="h-10 w-10" fallback={
      <Image src="/logo.png" alt="" width={40} height={40} className="h-10 w-10 object-contain" />
    }>
      <Leaf />
    </LivingIcon>
  )
}
