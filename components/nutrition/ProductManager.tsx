'use client'

import { productMatches } from '@/services/ministryCatalog'
import { MinistryCatalog, ProductStatus } from '@/components/quaderno/MinistryCatalog'
import React, { useState, useEffect, useCallback } from 'react'
import { 
  Package, 
  Plus, 
  Search, 
  Filter, 
  Edit, 
  Trash2, 
  Eye, 
  X,
  Save,
  Leaf,
  Beaker,
  Shield,
  Euro
} from 'lucide-react'
import { Garden } from '@/types'
import { 
  FertilizerProduct, 
  TreatmentProduct, 
  NutritionFilters 
} from '@/types/nutrition'
import { advancedNutritionService } from '@/services/advancedNutritionService'

interface ProductManagerProps {
  garden: Garden
}

type ProductType = 'fertilizer' | 'treatment'
type ProductFormData = {
  id?: string
  gardenId?: string
  name?: string
  brand?: string
  registrationNumber?: string
  requiresLicense?: boolean
  organicApproved?: boolean
  isActive?: boolean
  fertilizerType?: FertilizerProduct['fertilizerType']
  treatmentType?: TreatmentProduct['treatmentType']
  category?: string
  npkRatio?: string
  activeIngredient?: string
  minimumDosage?: number | null
  minimumDosageUnit?: TreatmentProduct['minimumDosageUnit']
  recommendedDosage?: number | null
  dosageUnit?: FertilizerProduct['dosageUnit'] | TreatmentProduct['dosageUnit']
  applicationMethod?: FertilizerProduct['applicationMethod'] | TreatmentProduct['applicationMethod']
  concentration?: number
  concentrationUnit?: TreatmentProduct['concentrationUnit']
  preharvest_interval_days?: number
  reentry_interval_hours?: number
  beeHazard?: boolean
  aquaticHazard?: boolean
}
type ProductFieldsProps = {
  formData: ProductFormData
  setFormData: React.Dispatch<React.SetStateAction<ProductFormData>>
  isReadOnly: boolean
}
const EMPTY_NUTRITION_FILTERS: NutritionFilters = {}

export default function ProductManager({ garden }: ProductManagerProps) {
  const [activeTab, setActiveTab] = useState<ProductType>('fertilizer')
  const [fertilizers, setFertilizers] = useState<FertilizerProduct[]>([])
  const [treatments, setTreatments] = useState<TreatmentProduct[]>([])
  const [loadError,setLoadError]=useState('')
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create')
  const [selectedProduct, setSelectedProduct] = useState<FertilizerProduct | TreatmentProduct | null>(null)
  const loadVersion = React.useRef(0)
  const loadProducts = useCallback(async () => {
    const version = ++loadVersion.current
    try {
      setLoading(true)
      setLoadError('')
      if (activeTab === 'fertilizer') {
        const data = await advancedNutritionService.getFertilizerProducts(garden.id, EMPTY_NUTRITION_FILTERS)
        if (version === loadVersion.current) setFertilizers(data)
      } else {
        const data = await advancedNutritionService.getTreatmentProducts(garden.id, EMPTY_NUTRITION_FILTERS)
        if (version === loadVersion.current) setTreatments(data)
      }
    } catch (error) {
      if (version === loadVersion.current) setLoadError(error instanceof Error ? error.message : 'Lettura dei prodotti non riuscita.')
    } finally {
      if (version === loadVersion.current) setLoading(false)
    }
  }, [activeTab, garden.id])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  const handleCreateProduct = () => {
    setSelectedProduct(null)
    setModalMode('create')
    setShowModal(true)
  }

  const handleEditProduct = (product: FertilizerProduct | TreatmentProduct) => {
    setSelectedProduct(product)
    setModalMode('edit')
    setShowModal(true)
  }

  const handleViewProduct = (product: FertilizerProduct | TreatmentProduct) => {
    setSelectedProduct(product)
    setModalMode('view')
    setShowModal(true)
  }

  const handleDeleteProduct = async (productId: string) => {
    if (!confirm('Sei sicuro di voler eliminare questo prodotto?')) return
    
    try {
      if (activeTab === 'fertilizer') {
        await advancedNutritionService.deleteFertilizerProduct(productId)
      } else {
        await advancedNutritionService.deleteTreatmentProduct(productId)
      }
      await loadProducts()
    } catch (error) {
      console.error('Error deleting product:', error)
    }
  }

  const filteredProducts = (activeTab === 'fertilizer' ? fertilizers : treatments).filter(product =>
    productMatches(product,searchTerm) ||
    (product.brand && product.brand.toLowerCase().includes(searchTerm.toLowerCase()))
  )

  const getProductTypeIcon = (type: string) => {
    switch (type) {
      case 'organic': return <Leaf className="text-green-600" size={16} />
      case 'mineral': return <Beaker className="text-blue-600" size={16} />
      case 'chemical': return <Beaker className="text-red-600" size={16} />
      case 'pesticide': return <Shield className="text-red-600" size={16} />
      case 'fungicide': return <Shield className="text-orange-600" size={16} />
      case 'herbicide': return <Shield className="text-yellow-600" size={16} />
      default: return <Package className="text-gray-600" size={16} />
    }
  }

  const getStockStatus = (product: FertilizerProduct | TreatmentProduct) => {
    if (!product.currentStock || !product.stockUnit) return null
    
    const stock = product.currentStock
    if (stock <= 0) {
      return { status: 'empty', color: 'text-red-600 bg-red-100', label: 'Esaurito' }
    } else if (stock <= 10) {
      return { status: 'low', color: 'text-yellow-600 bg-yellow-100', label: 'Scorte basse' }
    } else {
      return { status: 'good', color: 'text-green-600 bg-green-100', label: 'Disponibile' }
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-green-600 rounded-xl flex items-center justify-center">
              <Package className="text-white" size={24} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Gestione Prodotti</h1>
              <p className="text-gray-600">Catalogo fertilizzanti e trattamenti fitosanitari</p>
            </div>
          </div>
          <button
            onClick={handleCreateProduct}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
          >
            <Plus size={16} />
            Nuovo Prodotto
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex">
            <button
              onClick={() => setActiveTab('fertilizer')}
              className={`flex items-center gap-2 py-4 px-6 border-b-2 font-medium text-sm ${
                activeTab === 'fertilizer'
                  ? 'border-green-500 text-green-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <Leaf size={16} />
              Fertilizzanti ({fertilizers.length})
            </button>
            <button
              onClick={() => setActiveTab('treatment')}
              className={`flex items-center gap-2 py-4 px-6 border-b-2 font-medium text-sm ${
                activeTab === 'treatment'
                  ? 'border-green-500 text-green-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <Shield size={16} />
              Trattamenti ({treatments.length})
            </button>
          </nav>
        </div>

        {/* Search and Filters */}
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                maxLength={100}
                placeholder={activeTab === 'fertilizer' ? 'Cerca fertilizzanti...' : 'Nome, marca, principio attivo o numero di registrazione'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
              />
            </div>
            <button className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
              <Filter size={16} />
              Filtri
            </button>
          </div>
        </div>

        {/* Products List */}
        <div className="p-6">
          {activeTab === 'treatment' && searchTerm.trim() && <MinistryCatalog query={searchTerm}/>}
          {loadError ? <p role="alert">{loadError} <button type="button" className="underline" onClick={()=>void loadProducts()}>Riprova</button></p> : loading ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="animate-pulse">
                  <div className="h-20 bg-gray-100 rounded-lg"></div>
                </div>
              ))}
            </div>
          ) : activeTab === 'treatment' && filteredProducts.length === 0 ? (
            <p className="mt-4 text-sm text-gray-600">{searchTerm.trim()
              ? 'Nessuna scheda aziendale corrispondente.'
              : 'Cerca nel catalogo ministeriale per nome, principio attivo o numero di registrazione.'}</p>
          ) : filteredProducts.length === 0 ? (
            <div className="text-center py-12">
              <Package className="mx-auto h-12 w-12 text-gray-400 mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Nessun {activeTab === 'fertilizer' ? 'fertilizzante' : 'trattamento'} trovato
              </h3>
              <p className="text-gray-600 mb-6">
                {searchTerm ? 'Prova a modificare i criteri di ricerca' : 'Inizia aggiungendo il primo prodotto'}
              </p>
              <button
                onClick={handleCreateProduct}
                className="bg-green-600 text-white px-6 py-3 rounded-lg hover:bg-green-700 transition-colors"
              >
                Aggiungi Prodotto
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredProducts.map((product) => {
                const stockStatus = getStockStatus(product)
                const isFertilizer = 'fertilizerType' in product
                
                return (
                  <div key={product.id} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4 flex-1">
                        <div className="flex-shrink-0">
                          {isFertilizer 
                            ? getProductTypeIcon((product as FertilizerProduct).fertilizerType)
                            : getProductTypeIcon((product as TreatmentProduct).treatmentType)
                          }
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="font-semibold text-gray-900 truncate">{product.name}</h3>
                            {product.organicApproved && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                <Leaf size={12} className="mr-1" />
                                Bio
                              </span>
                            )}
                          </div>
                          
                          <div className="flex items-center gap-4 text-sm text-gray-600">
                            {product.brand && (
                              <span className="flex items-center gap-1">
                                <Package size={12} />
                                {product.brand}
                              </span>
                            )}
                            
                            {isFertilizer && (product as FertilizerProduct).npkRatio && (
                              <span className="flex items-center gap-1">
                                <Beaker size={12} />
                                NPK {(product as FertilizerProduct).npkRatio}
                              </span>
                            )}
                            
                            {!isFertilizer && (product as TreatmentProduct).activeIngredient && (
                              <span className="flex items-center gap-1">
                                <Beaker size={12} />
                                {(product as TreatmentProduct).activeIngredient}
                              </span>
                            )}
                            
                            {product.costPerUnit && (
                              <span className="flex items-center gap-1">
                                <Euro size={12} />
                                €{product.costPerUnit}/{product.stockUnit}
                              </span>
                            )}
                          </div>
                        </div>
                        
                        {stockStatus && (
                          <div className="flex-shrink-0">
                            <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${stockStatus.color}`}>
                              {stockStatus.label}
                            </span>
                            <div className="text-xs text-gray-500 mt-1 text-center">
                              {product.currentStock} {product.stockUnit}
                            </div>
                          </div>
                        )}
                      </div>
                      
                      <div className="flex items-center gap-2 ml-4">
                        <button
                          onClick={() => handleViewProduct(product)}
                          className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Visualizza dettagli"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          onClick={() => handleEditProduct(product)}
                          className="p-2 text-gray-600 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                          title="Modifica"
                        >
                          <Edit size={16} />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(product.id)}
                          className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Elimina"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Product Modal */}
      {showModal && (
        <ProductModal
          mode={modalMode}
          productType={activeTab}
          product={selectedProduct}
          garden={garden}
          onClose={() => setShowModal(false)}
          onSave={() => {
            setShowModal(false)
            loadProducts()
          }}
        />
      )}
    </div>
  )
}

// Product Modal Component
interface ProductModalProps {
  mode: 'create' | 'edit' | 'view'
  productType: ProductType
  product: FertilizerProduct | TreatmentProduct | null
  garden: Garden
  onClose: () => void
  onSave: () => void
}

function ProductModal({ mode, productType, product, garden, onClose, onSave }: ProductModalProps) {
  const [formData, setFormData] = useState<ProductFormData>({})
  const [saveError,setSaveError]=useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (product) {
      setFormData(product as ProductFormData)
    } else {
      // Initialize with default values
      setFormData({
        gardenId: garden.id,
        name: '',
        brand: '',
        organicApproved: false,
        isActive: true,
        ...(productType === 'fertilizer' ? {
          fertilizerType: 'organic',
          category: 'base',
          recommendedDosage: 0,
          dosageUnit: 'g_per_sqm',
          applicationMethod: 'soil'
        } : {
          treatmentType: 'pesticide',
          activeIngredient: '',
          concentration: 0,
          concentrationUnit: 'percentage',
          recommendedDosage: null,
          dosageUnit: 'kg_per_ha',
          applicationMethod: 'spray',
          preharvest_interval_days: 0,
          reentry_interval_hours: 0,
          beeHazard: false,
          aquaticHazard: false
        })
      })
    }
  }, [product, productType, garden.id])

  const handleSave = async () => {
    try {
      setSaveError('')
      if(productType==='treatment' && (!formData.concentration || formData.concentration<=0 ||
        (formData.concentrationUnit==='percentage' && formData.concentration>100))) {
        setSaveError('Inserisci la concentrazione indicata in etichetta. La percentuale deve essere maggiore di zero e al massimo 100.')
        return
      }
      if (productType === 'treatment' && formData.concentration && Number(formData.concentration.toFixed(6)) !== formData.concentration) {
        setSaveError('Indica la concentrazione con al massimo sei decimali.')
        return
      }
      if (productType === 'treatment' && formData.recommendedDosage &&
          (formData.recommendedDosage <= 0 || !/^\d+(\.\d{1,2})?$/.test(String(formData.recommendedDosage)))) {
        setSaveError('Inserisci una dose positiva con al massimo due decimali.')
        return
      }
      if (productType === 'treatment' && formData.minimumDosage != null &&
          (!formData.minimumDosageUnit || formData.minimumDosage <= 0 || !/^\d+(\.\d{1,2})?$/.test(String(formData.minimumDosage)))) {
        setSaveError('Per la dose minima indica un valore positivo con al massimo due decimali e la sua unità per ettaro.')
        return
      }
      setSaving(true)
      
      if (productType === 'fertilizer') {
        if (mode === 'create') {
          await advancedNutritionService.createFertilizerProduct(formData as Omit<FertilizerProduct, 'id' | 'createdAt' | 'updatedAt'>)
        } else {
          await advancedNutritionService.updateFertilizerProduct(formData.id!, formData as Partial<FertilizerProduct>)
        }
      } else {
        if (mode === 'create') {
          await advancedNutritionService.createTreatmentProduct(formData as Omit<TreatmentProduct, 'id' | 'createdAt' | 'updatedAt'>)
        } else {
          await advancedNutritionService.updateTreatmentProduct(formData.id!, formData as Partial<TreatmentProduct>)
        }
      }
      
      onSave()
    } catch (error) {
      setSaveError('Prodotto non salvato. Controlla i valori inseriti e riprova.')
      console.error('Error saving product:', error)
    } finally {
      setSaving(false)
    }
  }

  const isReadOnly = mode === 'view'

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div>
            <h2 className="text-xl font-bold text-gray-800">
              {mode === 'create' ? 'Nuovo' : mode === 'edit' ? 'Modifica' : 'Dettagli'} {' '}
              {productType === 'fertilizer' ? 'Fertilizzante' : 'Trattamento'}
            </h2>
            <p className="text-sm text-gray-600">
              {mode === 'create' ? 'Aggiungi un nuovo prodotto al catalogo' : 
               mode === 'edit' ? 'Modifica le informazioni del prodotto' :
               'Visualizza i dettagli del prodotto'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X size={20} className="text-gray-500" />
          </button>
        </div>

        {/* Form */}
        <div className="p-6 space-y-6">
          {productType==='treatment' && !isReadOnly && <MinistryCatalog onCopy={item=>
            setFormData(previous=>({...previous,name:item.name,registrationNumber:item.registration_number,
              minimumDosage: previous.registrationNumber === item.registration_number ? previous.minimumDosage : null,
              minimumDosageUnit: previous.registrationNumber === item.registration_number ? previous.minimumDosageUnit : null,
              recommendedDosage: previous.registrationNumber === item.registration_number ? previous.recommendedDosage : null,
              activeIngredient:item.active_ingredient??''}))}/>}
          {productType==='treatment' && formData.registrationNumber && <ProductStatus number={formData.registrationNumber}/>}
          {/* Basic Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Nome Prodotto *
              </label>
              <input
                type="text"
                value={formData.name || ''}
                onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, name: e.target.value }))}
                disabled={isReadOnly}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
                placeholder="Es: NPK 20-20-20"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Marca
              </label>
              <input
                type="text"
                value={formData.brand || ''}
                onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, brand: e.target.value }))}
                disabled={isReadOnly}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
                placeholder="Es: Compo, Valagro"
              />
            </div>

            {productType === 'treatment' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  N. autorizzazione ministeriale
                </label>
                <input
                  type="text"
                  value={formData.registrationNumber || ''}
                  onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, registrationNumber: e.target.value }))}
                  disabled={isReadOnly}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
                  placeholder="Es: 12345"
                />
                <label className="mt-3 flex items-center gap-2 text-sm">
                  <input type="checkbox" disabled={isReadOnly} checked={!!formData.requiresLicense}
                    onChange={e=>setFormData((prev: ProductFormData)=>({...prev,requiresLicense:e.target.checked}))}/>
                  Richiede patentino
                </label>
              </div>
            )}
          </div>

          {/* Type-specific fields */}
          {productType === 'fertilizer' ? (
            <FertilizerFields 
              formData={formData} 
              setFormData={setFormData} 
              isReadOnly={isReadOnly} 
            />
          ) : (
            <TreatmentFields 
              formData={formData} 
              setFormData={setFormData} 
              isReadOnly={isReadOnly} 
            />
          )}

          {/* Organic Certification */}
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="organicApproved"
              checked={formData.organicApproved || false}
              onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, organicApproved: e.target.checked }))}
              disabled={isReadOnly}
              className="rounded border-gray-300 text-green-600 focus:ring-green-500"
            />
            <label htmlFor="organicApproved" className="text-sm font-medium text-gray-700">
              Approvato per agricoltura biologica
            </label>
          </div>
        </div>

        {saveError && <p role="alert" className="mx-6 mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-900">{saveError}</p>}
        {/* Footer */}
        <div className="flex justify-between p-6 border-t border-gray-200">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
          >
            {isReadOnly ? 'Chiudi' : 'Annulla'}
          </button>
          
          {!isReadOnly && (
            <button
              onClick={handleSave}
              disabled={saving || !formData.name}
              className="flex items-center gap-2 px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                  Salvando...
                </>
              ) : (
                <>
                  <Save size={16} />
                  Salva
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// Fertilizer-specific fields
function FertilizerFields({ formData, setFormData, isReadOnly }: ProductFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Tipo Fertilizzante
          </label>
          <select
            value={formData.fertilizerType || 'organic'}
            onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, fertilizerType: e.target.value as FertilizerProduct['fertilizerType'] }))}
            disabled={isReadOnly}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
          >
            <option value="organic">Organico</option>
            <option value="mineral">Minerale</option>
            <option value="chemical">Chimico</option>
            <option value="mixed">Misto</option>
            <option value="bio_stimulant">Biostimolante</option>
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Rapporto NPK
          </label>
          <input
            type="text"
            value={formData.npkRatio || ''}
            onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, npkRatio: e.target.value }))}
            disabled={isReadOnly}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
            placeholder="Es: 20-20-20"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Dosaggio Raccomandato
          </label>
          <input
            type="number"
            value={formData.recommendedDosage || ''}
            onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, recommendedDosage: parseFloat(e.target.value) || 0 }))}
            disabled={isReadOnly}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
            min="0"
            step="0.1"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Unità Dosaggio
          </label>
          <select
            value={formData.dosageUnit || 'g_per_sqm'}
            onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, dosageUnit: e.target.value as FertilizerProduct['dosageUnit'] }))}
            disabled={isReadOnly}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
          >
            <option value="g_per_sqm">g/m²</option>
            <option value="ml_per_liter">ml/L</option>
            <option value="kg_per_ha">kg/ha</option>
            <option value="l_per_ha">L/ha</option>
          </select>
        </div>
      </div>
    </>
  )
}

// Treatment-specific fields
function TreatmentFields({ formData, setFormData, isReadOnly }: ProductFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Tipo Trattamento
          </label>
          <select
            value={formData.treatmentType || 'pesticide'}
            onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, treatmentType: e.target.value as TreatmentProduct['treatmentType'] }))}
            disabled={isReadOnly}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
          >
            <option value="pesticide">Pesticida</option>
            <option value="fungicide">Fungicida</option>
            <option value="herbicide">Erbicida</option>
            <option value="insecticide">Insetticida</option>
            <option value="bactericide">Battericida</option>
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Principio Attivo
          </label>
          <input
            type="text"
            value={formData.activeIngredient || ''}
            onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, activeIngredient: e.target.value }))}
            disabled={isReadOnly}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
            placeholder="Es: Rame ossicloruro"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 text-sm font-medium md:grid-cols-2">
        <label>Dose di catalogo (facoltativa)
          <input type="number" min="0.01" step="0.01" disabled={isReadOnly} className="mt-2 block w-full rounded-lg border px-3 py-2"
            value={formData.recommendedDosage || ''} onChange={e=>setFormData(prev=>({...prev,recommendedDosage:e.target.valueAsNumber || null}))}/>
        </label>
        <label>Unità della dose di catalogo
          <select disabled={isReadOnly} className="mt-2 block w-full rounded-lg border px-3 py-2" value={formData.dosageUnit}
            onChange={e=>setFormData(prev=>({...prev,dosageUnit:e.target.value as TreatmentProduct['dosageUnit']}))}>
            <option value="kg_per_ha">kg/ha</option><option value="l_per_ha">L/ha</option>
            <option value="ml_per_liter">ml/L</option><option value="g_per_liter">g/L</option>
          </select>
        </label>
        <label>Dose minima per ettaro (facoltativa)
          <input type="number" min="0.01" step="0.01" disabled={isReadOnly} className="mt-2 block w-full rounded-lg border px-3 py-2"
            value={formData.minimumDosage ?? ''} onChange={e=>{
              const value=e.target.valueAsNumber
              setFormData(prev=>({...prev,minimumDosage:Number.isFinite(value)?value:null,
                minimumDosageUnit:Number.isFinite(value)?prev.minimumDosageUnit:null}))
            }}/>
        </label>
        <label>Unità della dose minima
          <select disabled={isReadOnly || formData.minimumDosage==null} className="mt-2 block w-full rounded-lg border px-3 py-2"
            value={formData.minimumDosageUnit??''} onChange={e=>setFormData(prev=>({...prev,minimumDosageUnit:e.target.value as TreatmentProduct['minimumDosageUnit']}))}>
            <option value="" disabled>Seleziona unità</option><option value="kg_per_ha">kg/ha</option><option value="l_per_ha">L/ha</option>
          </select>
        </label>
        <label>Concentrazione in etichetta *
          <input type="number" step="any" min="0" disabled={isReadOnly} className="mt-2 block w-full rounded-lg border px-3 py-2"
            value={formData.concentration||''} onChange={e=>setFormData(prev=>({...prev,concentration:Number(e.target.value)}))}/>
        </label>
        <label>Unità di concentrazione
          <select className="mt-2 block w-full rounded-lg border px-3 py-2" disabled={isReadOnly} value={formData.concentrationUnit||'percentage'}
            onChange={e=>setFormData(prev=>({...prev,concentrationUnit:e.target.value as TreatmentProduct['concentrationUnit']}))}>
            <option value="percentage">%</option><option value="g_per_liter">g/L</option><option value="mg_per_liter">mg/L</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Giorni di Carenza
          </label>
          <input
            type="number"
            value={formData.preharvest_interval_days || ''}
            onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, preharvest_interval_days: parseInt(e.target.value) || 0 }))}
            disabled={isReadOnly}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
            min="0"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Ore di Rientro
          </label>
          <input
            type="number"
            value={formData.reentry_interval_hours || ''}
            onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, reentry_interval_hours: parseInt(e.target.value) || 0 }))}
            disabled={isReadOnly}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 disabled:bg-gray-50"
            min="0"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="beeHazard"
            checked={formData.beeHazard || false}
            onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, beeHazard: e.target.checked }))}
            disabled={isReadOnly}
            className="rounded border-gray-300 text-red-600 focus:ring-red-500"
          />
          <label htmlFor="beeHazard" className="text-sm font-medium text-gray-700">
            Pericoloso per le api
          </label>
        </div>
        
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="aquaticHazard"
            checked={formData.aquaticHazard || false}
            onChange={(e) => setFormData((prev: ProductFormData) => ({ ...prev, aquaticHazard: e.target.checked }))}
            disabled={isReadOnly}
            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          <label htmlFor="aquaticHazard" className="text-sm font-medium text-gray-700">
            Pericoloso per ambiente acquatico
          </label>
        </div>
      </div>
    </>
  )
}
