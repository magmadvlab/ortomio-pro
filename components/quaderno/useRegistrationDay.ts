'use client'

import { useEffect, useState } from 'react'
import { calendarDate } from '@/services/qdcaCompliance'

const today = () => calendarDate(new Date().toISOString())

export function useRegistrationDay() {
  const [day, setDay] = useState(today)
  useEffect(() => {
    const update = () => setDay(today())
    const timer = window.setInterval(update, 60000)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', update)
    }
  }, [])
  return day
}
