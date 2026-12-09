'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { removeGarden } from '@/lib/gardens/removeGarden'
import { Trash2, Archive, Edit, MapPin, Calendar, Plus, Home, Layers } from 'lucide-react'
import { useStorage } from '@/packages/core/hooks/useStorage'
import { useGarden } from '@/packages/core/hooks/useGarden'
import { Garden } from '@/types'
import { format } from 'date-fns'
import { it } from 'date-fns/locale'
import { AddStructureModal, StructureUpdate, ExistingStructures } from '../gardens/AddStructureModal'

export function GardenManager() {
  const { storageProvider } = useStorage()
  const { activeGarden, setActiveGarden, gardens: gardensFromHook, loading: loadingFromHook, refreshGardens } = useGarden()
  const [deleting, setDeleting] = useState<string | null>(null)
  const [addingStructuresFor, setAddingStructuresFor] = useState<Garden | null>(null)

  // Usa i dati dal hook invece di caricarli separatamente
  const gardens = gardensFromHook
  const loading = loadingFromHook

  const loadGardens = async () => {
    await refreshGardens()
  }

  const handleDelete = async (gardenId: string, gardenName: string) => {
    try {
      setDeleting(gardenId)
      if (!await removeGarden(storageProvider, { id: gardenId, name: gardenName })) return
      if (activeGarden?.id === gardenId) {
        setActiveGarden(gardens?.find(g => g.id !== gardenId) ?? null)
      }
      await loadGardens()
    } catch {
      alert(storageProvider.archiveGarden ? 'Archiviazione non riuscita.' : 'Eliminazione non riuscita.')
    } finally {
      setDeleting(null)
    }
  }

  const handleSetActive = async (garden: Garden) => {
    try {
      setActiveGarden(garden)
      alert(`✅ Orto attivo: ${garden.name}`)
    } catch (error) {
      console.error('Error setting active garden:', error)
    }
  }

  const handleAddStructures = (garden: Garden) => {
    setAddingStructuresFor(garden)
  }

  const handleSaveStructures = async (structures: StructureUpdate) => {
    if (!addingStructuresFor) return

    try {
      console.log('addingStructuresFor:', addingStructuresFor)
      console.log('structures:', structures)

      // Merge delle nuove strutture con i dati esistenti del garden
      const updatedGarden: Garden = {
        ...addingStructuresFor,
        // Aggiungi le nuove strutture mantenendo quelle esistenti
        hydroponicConfig: structures.hydroponicConfig || addingStructuresFor.hydroponicConfig,
        aquaponicConfig: structures.aquaponicConfig || addingStructuresFor.aquaponicConfig,
        aeroponicConfig: structures.aeroponicConfig || addingStructuresFor.aeroponicConfig,
        potCount: structures.potCount !== undefined ? structures.potCount : addingStructuresFor.potCount,
        potDiameter: structures.potDiameter !== undefined ? structures.potDiameter : addingStructuresFor.potDiameter,
        bedCount: structures.bedCount !== undefined ? structures.bedCount : addingStructuresFor.bedCount,
        bedLength: structures.bedLength !== undefined ? structures.bedLength : addingStructuresFor.bedLength,
        bedWidth: structures.bedWidth !== undefined ? structures.bedWidth : addingStructuresFor.bedWidth,
        containerCount: structures.containerCount !== undefined ? structures.containerCount : addingStructuresFor.containerCount,
        containerLength: structures.containerLength !== undefined ? structures.containerLength : addingStructuresFor.containerLength,
        containerWidth: structures.containerWidth !== undefined ? structures.containerWidth : addingStructuresFor.containerWidth,
        containerHeight: structures.containerHeight !== undefined ? structures.containerHeight : addingStructuresFor.containerHeight,
      }

      await storageProvider.updateGarden(addingStructuresFor.id, updatedGarden)
      await loadGardens()

      // Se è l'orto attivo, aggiorna anche quello
      if (activeGarden?.id === addingStructuresFor.id) {
        setActiveGarden(updatedGarden)
      }

      setAddingStructuresFor(null)
      alert('✅ Strutture aggiunte con successo!')
    } catch (error) {
      console.error('Error adding structures:', error)
      alert('❌ Errore durante l\'aggiunta delle strutture')
    }
  }

  const getExistingStructures = (garden: Garden): ExistingStructures => {
    return {
      hasHydroponic: !!garden.hydroponicConfig,
      hasAquaponic: !!garden.aquaponicConfig,
      hasAeroponic: !!garden.aeroponicConfig,
      hasPots: !!garden.potCount && garden.potCount > 0,
      hasBeds: !!garden.bedCount && garden.bedCount > 0,
      hasContainers: !!garden.containerCount && garden.containerCount > 0
    }
  }

  const formatArea = (sizeSqMeters: number, sizeUnit?: string): string => {
    const unit = sizeUnit || 'sqm'

    if (unit === 'hectare') {
      return `${(sizeSqMeters / 10000).toFixed(2)} ha`
    }
    if (unit === 'are') {
      return `${(sizeSqMeters / 100).toFixed(1)} are`
    }
    return `${sizeSqMeters.toFixed(0)} m²`
  }

  if (loading) {
    return (
      <div className="text-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600 mx-auto"></div>
        <p className="text-gray-600 mt-2">Caricamento orti...</p>
      </div>
    )
  }

  if (gardens.length === 0) {
    return (
      <div className="bg-gray-50 rounded-xl p-8 text-center">
        <Home size={48} className="mx-auto text-gray-400 mb-3" />
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          Nessun orto configurato
        </h3>
        <p className="text-gray-600 mb-4">
          Crea il tuo primo orto per iniziare a pianificare
        </p>
        <button
          onClick={() => window.location.href = '/app'}
          className="inline-flex items-center gap-3 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
        >
          <Plus size={18} />
          Crea Orto
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">
          I Tuoi Orti ({gardens.length})
        </h3>
      </div>

      <div className="space-y-3">
        {gardens.map(garden => {
          const isActive = activeGarden?.id === garden.id
          const isDeleting = deleting === garden.id

          return (
            <div
              key={garden.id}
              className={`
                relative rounded-xl border-2 p-4 transition-all
                ${isActive
                  ? 'border-green-500 bg-green-50'
                  : 'border-gray-200 bg-white hover:border-gray-300'
                }
                ${isDeleting ? 'opacity-50' : ''}
              `}
            >
              {isActive && (
                <div className="absolute top-3 right-2">
                  <span className="inline-flex items-center gap-3 px-2 py-1 bg-green-600 text-white text-xs rounded-full font-medium">
                    ✓ Attivo
                  </span>
                </div>
              )}

              <div className="mb-3">
                <h4 className="text-lg font-bold text-gray-900 mb-1">
                  {garden.name}
                </h4>
                {garden.primaryCrop && (
                  <span className="inline-block px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-full">
                    {garden.primaryCrop.label}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4 text-sm">
                <div className="flex items-center gap-3 text-gray-600">
                  <MapPin size={14} />
                  <span>{formatArea(garden.sizeSqMeters, garden.sizeUnit)}</span>
                </div>
                <div className="flex items-center gap-3 text-gray-600">
                  <Calendar size={14} />
                  <span>
                    {format(new Date(garden.createdAt), 'd MMM yyyy', { locale: it })}
                  </span>
                </div>
              </div>

              {garden.coordinates && (
                <div className="text-xs text-gray-500 mb-4">
                  📍 {garden.coordinates.latitude.toFixed(4)}, {garden.coordinates.longitude.toFixed(4)}
                </div>
              )}

              <div className="flex flex-col gap-3 pt-3 border-t border-gray-200">
                {/* Prima riga - Aggiungi Struttura */}
                <button
                  onClick={() => handleAddStructures(garden)}
                  disabled={isDeleting}
                  className="w-full px-4 py-3 text-base border border-purple-600 text-purple-600 rounded-lg hover:bg-purple-50 transition-colors disabled:opacity-50 flex items-center justify-center gap-3 text-sm font-medium"
                  title="Aggiungi strutture all'orto"
                >
                  <Layers size={16} />
                  Aggiungi Struttura
                </button>

                {/* Seconda riga - Altri pulsanti */}
                <div className="flex gap-3">
                  {!isActive && (
                    <button
                      onClick={() => handleSetActive(garden)}
                      disabled={isDeleting}
                      className="flex-1 px-4 py-3 text-base border border-green-600 text-green-600 rounded-lg hover:bg-green-50 transition-colors disabled:opacity-50 text-sm font-medium"
                    >
                      Rendi Attivo
                    </button>
                  )}

                  <Link
                    href={`/app/garden/rows?garden=${garden.id}`}
                    className="px-4 py-3 text-base border border-blue-600 text-blue-600 rounded-lg hover:bg-blue-50 transition-colors flex items-center gap-3"
                    title="Gestisci filari orto"
                  >
                    <Edit size={16} />
                    Gestisci Filari
                  </Link>

                  <button
                    onClick={() => handleDelete(garden.id, garden.name)}
                    disabled={isDeleting}
                    className="px-4 py-3 text-base border border-red-600 text-red-600 rounded-lg hover:bg-red-50 transition-colors disabled:opacity-50 flex items-center gap-3"
                    title={storageProvider.archiveGarden ? 'Archivia orto' : 'Elimina orto'}
                  >
                    {isDeleting ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-red-600"></div>
                        {storageProvider.archiveGarden ? 'Archiviazione…' : 'Eliminazione…'}
                      </>
                    ) : (
                      <>
                        {storageProvider.archiveGarden ? <><Archive size={16} />Archivia</> : <><Trash2 size={16} />Elimina</>}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {storageProvider.archiveGarden
        ? <Link className="mt-6 block text-emerald-800 underline" href="/app/quaderno">Consulta gli orti archiviati nel Quaderno</Link>
        : <p className="mt-6 text-red-800">L’eliminazione di un orto e di tutti i dati associati è irreversibile.</p>}

      {/* Add Structure Modal */}
      {addingStructuresFor && (
        <AddStructureModal
          isOpen={true}
          onClose={() => setAddingStructuresFor(null)}
          onSave={handleSaveStructures}
          existingStructures={getExistingStructures(addingStructuresFor)}
        />
      )}
    </div>
  )
}
