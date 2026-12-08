'use client'

import React, { useEffect, useState } from 'react'
import { GardenTask } from '@/types'
import { Trophy } from 'lucide-react'
import { LivingGrowth } from '@/components/living'

interface ProgressCardProps {
  tasks: GardenTask[]
  gardenId?: string
}

export function ProgressCard({ tasks, gardenId }: ProgressCardProps) {
  const [challengeProgress, setChallengeProgress] = useState<{
    title: string
    progress: number
    target: number
    badge?: { emoji: string; name: string }
    isCompleted: boolean
  } | null>(null)

  useEffect(() => {
    const loadChallengeProgress = () => {
      try {
        if (!gardenId) {
          setChallengeProgress(null)
          return
        }

        // Traguardi operativi progressivi, senza gamification giornaliera.
        const sowingCount = (tasks || []).filter(t => t.taskType === 'Sowing' && t.completed).length
        const harvestCount = (tasks || []).filter(t => t.taskType === 'Harvest' && t.completed).length

        if (sowingCount >= 5 && sowingCount < 10) {
          setChallengeProgress({
            title: 'Pollice Verde',
            progress: sowingCount,
            target: 10,
            badge: { emoji: '🌱', name: 'Pollice Verde' },
            isCompleted: false
          })
          return
        }

        if (sowingCount >= 10 && sowingCount < 20) {
          setChallengeProgress({
            title: 'Maestro Seminatore',
            progress: sowingCount,
            target: 20,
            badge: { emoji: '👨‍🌾', name: 'Maestro Seminatore' },
            isCompleted: false
          })
          return
        }

        if (harvestCount === 1) {
          setChallengeProgress({
            title: 'Primo Raccolto',
            progress: 1,
            target: 1,
            badge: { emoji: '🍅', name: 'Primo Raccolto' },
            isCompleted: true
          })
          return
        }

        setChallengeProgress(null)
      } catch (error) {
        console.error('Error loading challenge progress:', error)
        setChallengeProgress(null)
      }
    }

    loadChallengeProgress()
  }, [gardenId, tasks])

  if (!challengeProgress) {
    return null
  }

  const progressPercentage = Math.min((challengeProgress.progress / challengeProgress.target) * 100, 100)

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
        <h3 className="text-base font-semibold text-gray-900 mb-3 flex items-center gap-3">
          <Trophy className="text-amber-500" size={18} />
          Prossimo Traguardo
        </h3>
        
        <div className="flex items-center gap-5">
          <div className="flex-1">
            <div className="font-semibold text-gray-900 mb-1">
              {challengeProgress.badge?.emoji} {challengeProgress.title}
            </div>
            <div className="text-sm text-gray-500 mb-3">
              {challengeProgress.progress}/{challengeProgress.target} completati
            </div>
            <div className="h-2.5 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-green-500 to-green-400 rounded-full transition-all duration-300"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
          </div>
          
          {/* Badge Icon */}
          <LivingGrowth
            progress={progressPercentage / 100}
            label={`Avanzamento ${Math.round(progressPercentage)}%`}
            className="h-20 w-16 rounded-2xl bg-amber-50"
            fallback={
              <div className="w-15 h-15 bg-amber-100 rounded-full flex items-center justify-center flex-shrink-0">
                <span className="text-3xl">{challengeProgress.badge?.emoji || '🏆'}</span>
              </div>
            }
          />
        </div>
        
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-gray-500">
            {challengeProgress.isCompleted ? 'Completato!' : `${challengeProgress.target - challengeProgress.progress} rimanenti`}
          </span>
        </div>
      </div>
  )
}
