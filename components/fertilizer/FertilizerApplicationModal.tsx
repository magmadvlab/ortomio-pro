'use client'

import React, { useState, useMemo, useEffect, useCallback } from 'react'
import { GardenTask, FertilizerApplicationLogDB, GardenBed, GardenRow } from '@/types'
import { X, Calendar, AlertCircle, Layers } from 'lucide-react'
import { format } from 'date-fns'
import { it } from 'date-fns/locale'
import {
  allFertilizers,
  getFertilizerById,
  FertilizerProduct
} from '@/data/fertilizers'
import { useStorage } from '@/packages/core/hooks/useStorage'

interface FertilizerApplicationModalProps {
  task: GardenTask
  onApply: (data: Omit<FertilizerApplicationLogDB, 'id' | 'createdAt'>) => void
  onSkip: () => void
}

export function FertilizerApplicationModal({
  task,
  onApply,
  onSkip
}: FertilizerApplicationModalProps) {
  const { storageProvider } = useStorage()

  // Prodotti realmente in scorta per questo orto (quantity > 0)
  const [stockedFertilizers, setStockedFertilizers] = useState<FertilizerProduct[]>([])
  const [stockLoaded, setStockLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!task.gardenId) {
      setStockLoaded(true)
      return
    }
    storageProvider.getFertilizerInventory(task.gardenId)
      .then(items => {
        if (cancelled) return
        const stocked = items
          .filter(item => item.quantity > 0)
          .map(item => allFertilizers.find(product =>
            product.id === item.product_id ||
            product.name.toLowerCase() === item.product_name.toLowerCase()
          ))
          .filter((product): product is FertilizerProduct => Boolean(product))
        setStockedFertilizers(stocked)
      })
      .catch(error => {
        console.error('Error loading fertilizer inventory:', error)
        if (!cancelled) setStockedFertilizers([])
      })
      .finally(() => {
        if (!cancelled) setStockLoaded(true)
      })
    return () => { cancelled = true }
  }, [task.gardenId, storageProvider])

  // Suggerimento prodotto: preferisce uno realmente in scorta, coerente con la
  // fase della pianta (azoto in vegetativa, fosforo/potassio in fioritura/
  // fruttificazione); ripiega sul catalogo generico solo se nulla e' in scorta.
  const suggestedProduct = useMemo(() => {
    const genericFallback = task.stage === 'Vegetative'
      ? getFertilizerById('npk_20_10_10') || getFertilizerById('blood_meal')
      : task.stage === 'Flowering' || task.stage === 'Fruiting'
        ? getFertilizerById('npk_10_20_20') || getFertilizerById('bone_meal')
        : getFertilizerById('npk_15_15_15') || getFertilizerById('compost_mature')

    if (stockedFertilizers.length === 0) return genericFallback

    const withNpk = stockedFertilizers.filter(product => product.npk)
    if (withNpk.length === 0) return stockedFertilizers[0] || genericFallback

    const scored = withNpk.map(product => ({
      product,
      score: task.stage === 'Vegetative'
        ? product.npk!.n
        : task.stage === 'Flowering' || task.stage === 'Fruiting'
          ? product.npk!.p + product.npk!.k
          : -(Math.abs(product.npk!.n - product.npk!.p) + Math.abs(product.npk!.p - product.npk!.k))
    }))
    scored.sort((a, b) => b.score - a.score)
    return scored[0]?.product || genericFallback
  }, [task.stage, stockedFertilizers])

  const [selectedProduct, setSelectedProduct] = useState<FertilizerProduct | undefined>(suggestedProduct)
  const [userChangedProduct, setUserChangedProduct] = useState(false)

  useEffect(() => {
    if (stockLoaded && !userChangedProduct) {
      setSelectedProduct(suggestedProduct)
    }
  }, [stockLoaded, suggestedProduct, userChangedProduct])
  const [dosageAmount, setDosageAmount] = useState<string>('')
  const [method, setMethod] = useState<'incorporated' | 'surface' | 'fertigation' | 'foliar'>('surface')
  const [shouldRepeat, setShouldRepeat] = useState(true) // Default TRUE per fertilizzazione
  const [frequencyDays, setFrequencyDays] = useState<number>(14) // Default 2 settimane
  const [notes, setNotes] = useState<string>('')

  // Micro-zone tracking: beds e rows
  const [beds, setBeds] = useState<GardenBed[]>([])
  const [rows, setRows] = useState<GardenRow[]>([])
  const [selectedBed, setSelectedBed] = useState<string>(task.bedId || '')
  const [selectedRow, setSelectedRow] = useState<string>('')

  const loadGardenStructure = useCallback(async () => {
    try {
      const gardenBeds = await storageProvider.getGardenBeds(task.gardenId)
      setBeds(gardenBeds || [])
    } catch (error) {
      console.error('Error loading garden beds:', error)
    }
  }, [storageProvider, task.gardenId])

  const loadRows = useCallback(async (bedId: string) => {
    try {
      const bedRows = await storageProvider.getGardenRows(bedId)
      setRows(bedRows || [])
    } catch (error) {
      console.error('Error loading rows:', error)
      setRows([])
    }
  }, [storageProvider])

  // Carica beds e rows
  useEffect(() => {
    void loadGardenStructure()
  }, [loadGardenStructure])

  useEffect(() => {
    // Carica rows quando cambia bed selezionato
    if (selectedBed) {
      void loadRows(selectedBed)
    } else {
      setRows([])
      setSelectedRow('')
    }
  }, [loadRows, selectedBed])

  const selectedBedArea = useMemo(
    () => beds.find((bed) => bed.id === selectedBed)?.areaSqMeters,
    [beds, selectedBed]
  )
  const fertilizerGrowthPhase =
    task.stage === 'Germination' ||
    task.stage === 'Vegetative' ||
    task.stage === 'Flowering' ||
    task.stage === 'Fruiting'
      ? task.stage
      : null

  // Calcola dosaggio suggerito
  const suggestedDosage = useMemo(() => {
    if (!selectedProduct) return null

    // Area dalla bed o default 1m²
    const area = selectedBedArea || 1

    // Dosaggio min consigliato
    const dosagePerSqm = selectedProduct.dosagePerSqm.min
    const totalDosage = dosagePerSqm * area

    return {
      amount: Math.round(totalDosage * 10) / 10,
      unit: selectedProduct.dosagePerSqm.unit
    }
  }, [selectedBedArea, selectedProduct])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedProduct) {
      alert('Seleziona un prodotto fertilizzante')
      return
    }

    const amount = parseFloat(dosageAmount)
    if (isNaN(amount) || amount <= 0) {
      alert('Inserisci una quantità valida')
      return
    }

    const applicationDate = new Date().toISOString().split('T')[0]

    // Calcola next_application_date se ripetizione abilitata
    const nextDate = shouldRepeat
      ? new Date(Date.now() + frequencyDays * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      : undefined

    try {
      await onApply({
        gardenId: task.gardenId,
        taskId: task.id,
        bedId: selectedBed || null,
        bedRowId: selectedRow || null,

        fertilizerProductId: selectedProduct.id,
        fertilizerProductName: selectedProduct.name,
        fertilizerType: selectedProduct.type,
        npk: selectedProduct.npk || null,

        applicationDate,
        areaSqm: selectedBedArea || null,
        dosageAmount: amount,
        dosageUnit: selectedProduct.dosagePerSqm.unit,
        method,

        growthPhase: fertilizerGrowthPhase,

        nextApplicationDate: nextDate || null,
        frequencyDays: shouldRepeat ? frequencyDays : null,

        notes: notes.trim() || null
      })
    } catch (error) {
      console.error('Error applying fertilizer through unified flow:', error)
      alert(error instanceof Error ? error.message : 'Errore durante la registrazione della fertilizzazione')
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-[90vw] md:max-w-md max-h-[90vh] overflow-y-auto w-full shadow-xl max-h-[90vh] overflow-y-auto">
        {/* Header verde come harvest */}
        <div className="bg-gradient-to-r from-green-600 to-emerald-600 text-white p-4 rounded-t-xl sticky top-0 z-10">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg md:text-xl font-bold">Fertilizzazione</h2>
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
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Fase pianta */}
          {task.stage && (
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-700">Fase pianta:</span>
                <span className="font-semibold text-purple-700">{task.stage}</span>
              </div>
            </div>
          )}

          {/* Suggerimento AI */}
          {suggestedProduct && suggestedDosage && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-sm text-blue-900 font-medium">
                Suggerito: {suggestedProduct.name}
              </p>
              <p className="text-xs text-blue-700 mt-1">
                Dosaggio consigliato: <strong>{suggestedDosage.amount} {suggestedDosage.unit}</strong>
              </p>
              {suggestedProduct.npk && (
                <p className="text-xs text-blue-700 mt-1">
                  NPK: {suggestedProduct.npk.n}-{suggestedProduct.npk.p}-{suggestedProduct.npk.k}
                </p>
              )}
            </div>
          )}

          {/* Micro-zone: Dove applicare */}
          {beds.length > 0 && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <div className="flex items-center gap-3 mb-2">
                <Layers size={16} className="text-green-600" />
                <h4 className="text-sm font-semibold text-gray-900">Dove applicare (opzionale)</h4>
              </div>

              {/* Bed selector */}
              <div className="mb-2">
                <label className="text-xs font-medium text-gray-700 mb-1 block">
                  Aiuola/Letto
                </label>
                <select
                  value={selectedBed}
                  onChange={(e) => setSelectedBed(e.target.value)}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-green-500"
                >
                  <option value="">Tutto l'orto</option>
                  {beds.map(bed => (
                    <option key={bed.id} value={bed.id}>{bed.name}</option>
                  ))}
                </select>
              </div>

              {/* Rows selector */}
              {rows.length > 0 && selectedBed && (
                <div>
                  <label className="text-xs font-medium text-gray-700 mb-1 block">
                    Fila/Filare
                  </label>
                  <select
                    value={selectedRow}
                    onChange={(e) => setSelectedRow(e.target.value)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-green-500"
                  >
                    <option value="">Tutta l'aiuola</option>
                    {rows.map(row => (
                      <option key={row.id} value={row.id}>{row.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Selezione prodotto */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Fertilizzante *
            </label>
            {stockLoaded && selectedProduct && stockedFertilizers.some(p => p.id === selectedProduct.id) && (
              <p className="text-xs text-green-700 mb-1">✓ In scorta nel tuo inventario</p>
            )}
            <select
              value={selectedProduct?.id || ''}
              onChange={(e) => {
                setUserChangedProduct(true)
                setSelectedProduct(getFertilizerById(e.target.value))
              }}
              className="w-full px-4 py-3 text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              required
            >
              <option value="">Seleziona prodotto...</option>
              <optgroup label="Organici">
                {allFertilizers.filter(f => f.type === 'organic').map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </optgroup>
              <optgroup label="Minerali">
                {allFertilizers.filter(f => f.type === 'mineral').map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </optgroup>
              <optgroup label="Correttivi">
                {allFertilizers.filter(f => f.type === 'corrective').map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </optgroup>
              <optgroup label="Microelementi">
                {allFertilizers.filter(f => f.type === 'microelement').map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Dosaggio */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Quantità applicata *
            </label>
            <div className="flex gap-3">
              <input
                type="number"
                step="0.1"
                min="0"
                value={dosageAmount}
                onChange={(e) => setDosageAmount(e.target.value)}
                placeholder={suggestedDosage?.amount.toString() || '0'}
                className="flex-1 px-4 py-3 text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                required
              />
              <div className="px-4 py-3 text-base border border-gray-300 rounded-lg bg-gray-50 flex items-center">
                <span className="text-sm text-gray-700">
                  {selectedProduct?.dosagePerSqm.unit || 'g/m²'}
                </span>
              </div>
            </div>
          </div>

          {/* Metodo applicazione */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Metodo applicazione
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as typeof method)}
              className="w-full px-4 py-3 text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
            >
              <option value="surface">Copertura (Surface)</option>
              <option value="incorporated">Incorporato (Lavorazione)</option>
              <option value="fertigation">Fertirrigazione</option>
              <option value="foliar">Fogliare</option>
            </select>
          </div>

          {/* ⭐ Ripeti checkbox - KEY per scheduling! */}
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={shouldRepeat}
                onChange={(e) => setShouldRepeat(e.target.checked)}
                className="mt-0.5"
              />
              <div className="flex-1">
                <span className="text-sm font-medium text-gray-900">
                  Ripeti fertilizzazione automaticamente
                </span>
                {shouldRepeat && (
                  <div className="mt-2 flex items-center gap-3">
                    <span className="text-xs text-gray-600">Ogni</span>
                    <input
                      type="number"
                      min="7"
                      max="90"
                      value={frequencyDays}
                      onChange={(e) => setFrequencyDays(parseInt(e.target.value) || 14)}
                      className="w-16 px-2 py-1 border border-gray-300 rounded text-sm"
                    />
                    <span className="text-xs text-gray-600">giorni</span>
                  </div>
                )}
              </div>
            </label>
          </div>

          {/* Note */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Note (opzionale)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="w-full px-4 py-3 text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              placeholder="Osservazioni, condizioni meteo, ecc..."
            />
          </div>

          {/* Data */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Data applicazione
            </label>
            <div className="flex items-center gap-3 px-4 py-3 text-base border border-gray-300 rounded-lg bg-gray-50">
              <Calendar size={18} className="text-gray-400" />
              <span className="text-sm text-gray-700">
                {format(new Date(), 'dd MMMM yyyy', { locale: it })}
              </span>
            </div>
          </div>

          {/* Warning incompatibilità */}
          {selectedProduct?.incompatibilities && selectedProduct.incompatibilities.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex gap-3">
              <AlertCircle size={18} className="text-red-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-red-800">
                <strong>Attenzione!</strong> Non mescolare con:{' '}
                {selectedProduct.incompatibilities.map(id => getFertilizerById(id)?.name || id).join(', ')}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onSkip}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors font-medium active:scale-[0.98]"
            >
              Non adesso
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium active:scale-[0.98]"
            >
              Applica Fertilizzante
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
