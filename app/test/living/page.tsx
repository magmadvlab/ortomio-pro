import { notFound } from 'next/navigation'
import LivingShowcase from './LivingShowcase'

export const metadata = { title: 'Living UI', robots: { index: false, follow: false } }

export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <LivingShowcase />
}
