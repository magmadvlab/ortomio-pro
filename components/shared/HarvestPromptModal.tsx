'use client'

import React, { useState } from 'react'
import { GardenTask, HarvestLogData } from '@/types'
import { calculateExpectedYield, getMaturityInfo, type PlantMaturityContext } from '@/utils/plantMaturityDetector'
import { X, Camera, Star, Calendar } from 'lucide-react'
import { format } from 'date-fns'
import { it } from 'date-fns/locale'

interface HarvestPromptModalProps {
  task: GardenTask
  gardenContext?: PlantMaturityContext | null
  onHarvest: (harvestData: Omit<HarvestLogData, 'id' | 'gardenId'>) => void
  onSkip: () => void
}

export function HarvestPromptModal({ task, gardenContext, onHarvest, onSkip }: HarvestPromptModalProps) {
  const [quantity, setQuantity] = useState<string>('')
  const [unit, setUnit] = useState<'kg' | 'g' | 'units'>('kg')
  const [rating, setRating] = useState<HarvestLogData['rating']>(3)
  const [notes, setNotes] = useState<string>('')
  const [photo, setPhoto] = useState<string | null>(null)
  
  const expectedYield = calculateExpectedYield(task, gardenContext)
  const maturityInfo = getMaturityInfo(task, gardenContext)
  
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = (event) => {
        setPhoto(event.target?.result as string)
      }
      reader.readAsDataURL(file)
    }
  }
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    
    const harvestQuantity = parseFloat(quantity)
    if (isNaN(harvestQuantity) || harvestQuantity <= 0) {
      alert('Inserisci una quantità valida')
      return
    }
    
    onHarvest({
      plantName: task.plantName,
      quantity: harvestQuantity,
      unit,
      rating,
      date: new Date().toISOString().split('T')[0],
      notes: notes.trim() || undefined,
      photo: photo || undefined,
      taskId: task.id
    })
  }
  
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-[90vw] md:max-w-[90vw] md:max-w-md max-h-[95vh] sm:max-h-[95vh] sm:max-h-[90vh] overflow-y-auto max-h-[95vh] sm:max-h-[95vh] sm:max-h-[90vh] overflow-y-auto w-full shadow-xl">
        {/* Header */}
        <div className="bg-green-600 text-white p-4 rounded-t-xl">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg md:text-lg md:text-xl font-bold">Raccolto Pronto!</h2>
              <p className="text-sm opacity-90 mt-1">
                {task.plantName}{task.variety ? ` (${task.variety})` : ''}
              </p>
            </div>
            <button
              onClick={onSkip}
              className="text-white hover:text-gray-200 transition-colors"
            >
              <X size={24} />
            </button>
          </div>
        </div>
        
        {/* Content */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-4 sm:p-6 space-y-4">
          {/* Maturity Info */}
          {maturityInfo && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-700">Giorni dalla semina:</span>
                <span className="font-semibold text-gray-900">{maturityInfo.daysSincePlanting}</span>
              </div>
              <div className="flex items-center justify-between text-sm mt-1">
                <span className="text-gray-700">Maturità:</span>
                <span className="font-semibold text-green-600">{maturityInfo.maturityPercentage}%</span>
              </div>
            </div>
          )}
          
          {/* Expected Yield Hint */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm text-blue-900">
              Resa attesa stimata: <strong>{expectedYield.toFixed(1)} kg</strong>
            </p>
          </div>
          
          {/* Quantity */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Quantità raccolta *
            </label>
            <div className="flex gap-3">
              <input
                type="number"
                step="0.1"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder={expectedYield.toFixed(1)}
                className="flex-1 px-4 py-3 min-h-[44px] touch-manipulation text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                required
              />
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as 'kg' | 'g' | 'units')}
                className="px-4 py-3 min-h-[44px] touch-manipulation text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
              >
                <option value="kg">kg</option>
                <option value="g">g</option>
                <option value="units">unità</option>
              </select>
            </div>
          </div>
          
          {/* Rating */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Valutazione qualità
            </label>
            <div className="flex gap-3">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star as HarvestLogData['rating'])}
                  className={`p-1 transition-colors ${
                    star <= rating ? 'text-yellow-400' : 'text-gray-300'
                  }`}
                >
                  <Star size={24} fill={star <= rating ? 'currentColor' : 'none'} />
                </button>
              ))}
            </div>
          </div>
          
          {/* Photo */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Foto (opzionale)
            </label>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-3 px-4 py-2 min-h-[44px] touch-manipulation border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors active:scale-[0.98]">
                <Camera size={18} className="text-gray-600" />
                <span className="text-sm text-gray-700">Carica foto</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              {photo && (
                <div className="relative">
                  <img src={photo} alt="Preview" className="w-16 h-16 object-cover rounded" />
                  <button
                    type="button"
                    onClick={() => setPhoto(null)}
                    className="absolute -top-3 -right-2 bg-red-500 text-white rounded-full p-3"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
            </div>
          </div>
          
          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Note (opzionale)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="w-full px-4 py-3 min-h-[44px] touch-manipulation text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              placeholder="Osservazioni sul raccolto..."
            />
          </div>
          
          {/* Date */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Data raccolto
            </label>
            <div className="flex items-center gap-3 px-4 py-3 min-h-[44px] touch-manipulation text-base border border-gray-300 rounded-lg">
              <Calendar size={18} className="text-gray-400" />
              <span className="text-sm text-gray-700">
                {format(new Date(), 'dd MMMM yyyy', { locale: it })}
              </span>
            </div>
          </div>
          
          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onSkip}
              className="flex-1 px-4 py-2 min-h-[44px] touch-manipulation border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors font-medium active:scale-[0.98]"
            >
              Non ancora
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 min-h-[44px] touch-manipulation bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium active:scale-[0.98]"
            >
              Registra Raccolto
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}





