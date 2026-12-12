'use client'

import { isNvidiaId, visionModels } from '@/lib/ai/nvidiaModels'
import { chatProviders, isChatProvider } from '@/lib/ai/personalProviders'
import React, { useState, useEffect } from 'react'
import { Key, Plus, Trash2, TestTube, Check, X, AlertCircle, Info } from 'lucide-react'
import { 
  getUserAPIConfigurations, 
  saveAPIConfiguration, 
  updateAPIConfiguration, 
  deleteAPIConfiguration,
  testAPIConfiguration,
  type APIConfiguration,
  type ServiceType 
} from '@/services/apiConfigurationService'

const AI_PROVIDERS = Object.entries(chatProviders).map(([value,label]) => ({
  value, label, description: 'Usa una chiave personale con accesso a un modello per testo e immagini.',
}))
const LOCAL_PROVIDERS = [
  {value: 'ai_ollama', label: 'Ollama', description: 'Per le integrazioni locali, fuori dalla chat.'},
  {value: 'ai_local', label: 'Servizio locale', description: 'Per le integrazioni locali, fuori dalla chat.'},
]

const WEATHER_PROVIDERS: Array<{ value: ServiceType; label: string; description: string }> = [
  { 
    value: 'weather_openmeteo', 
    label: 'Open-Meteo (Default)', 
    description: 'Gratuito, no API key richiesta. Previsioni accurate.'
  },
  { 
    value: 'weather_weatherapi', 
    label: 'WeatherAPI.com', 
    description: 'Richiede API key. Previsioni dettagliate e storiche.'
  },
  { 
    value: 'weather_openweathermap', 
    label: 'OpenWeatherMap', 
    description: 'Richiede API key. Previsioni e dati meteo avanzati.'
  },
  { 
    value: 'weather_custom', 
    label: 'Servizio Meteo Custom', 
    description: 'Servizio meteo personalizzato con API compatibile.'
  },
]

export default function APIConfigurationForm() {
  const [configurations, setConfigurations] = useState<APIConfiguration[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState<string | null>(null)
  const [showAddForm, setShowAddForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  
  const [formData, setFormData] = useState<{
    service_type: ServiceType | ''
    provider_name: string
    api_key: string
    config: {
      model?: string
      base_url?: string
      temperature?: number
    }
    is_default: boolean
  }>({
    service_type: '',
    provider_name: '',
    api_key: '',
    config: {},
    is_default: false,
  })

  useEffect(() => {
    loadConfigurations()
  }, [])

  const [catalog, setCatalog] = useState<{models: typeof visionModels, live: boolean} | null>(null)
  const nvidia = formData.service_type === 'ai_nvidia'
  const selectedModel = formData.config.model || ''
  const validChoice = catalog?.models.some(model => model.id === selectedModel)
  useEffect(() => {
    if (!nvidia) return
    let current = true
    fetch('/api/api-configurations/nvidia-models')
      .then(response => response.json())
      .then(result => { if (current && Array.isArray(result.models)) setCatalog(result) })
      .catch(() => { if (current) setCatalog({models: visionModels, live: false}) })
    return () => {current = false}
  }, [nvidia])

  const loadConfigurations = async () => {
    try {
      setLoading(true)
      setLoadError(null)
      const configs = await getUserAPIConfigurations()
      setConfigurations(configs)
      if (!configs.length) setShowAddForm(true)
    } catch (error) {
      console.error('Errore caricamento configurazioni API:', error)
      setLoadError('Impossibile leggere le configurazioni. Riprova prima di aggiungerne una.')
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    if (nvidia && !validChoice) return
    const keyless = ['weather_openmeteo', 'ai_ollama', 'ai_local'].includes(formData.service_type)
    if (!formData.service_type || !formData.provider_name || (!editingId && !keyless && !formData.api_key.trim())) {
      alert('Compila tutti i campi obbligatori')
      return
    }

    if (isChatProvider(formData.service_type) && !formData.config.model?.trim()) {
      alert('Inserisci il nome del modello come appare nel pannello del servizio AI.')
      return
    }
    // Validazione tipo servizio
    const serviceType = formData.service_type as ServiceType
    if (!serviceType) {
      alert('Seleziona un tipo servizio valido')
      return
    }

    try {
      setSaving(true)
      
      if (editingId) {
        await updateAPIConfiguration(editingId, {
          service_type: serviceType,
          provider_name: formData.provider_name,
          api_key: formData.api_key.trim(),
          config: { ...formData.config, model: formData.config.model?.trim() },
          is_default: formData.is_default,
        })
      } else {
        await saveAPIConfiguration({
          user_id: '', // Verrà aggiunto dal servizio
          service_type: serviceType,
          provider_name: formData.provider_name,
          api_key: formData.api_key.trim(),
          config: { ...formData.config, model: formData.config.model?.trim() },
          is_default: formData.is_default,
        })
      }

      await loadConfigurations()
      resetForm()
    } catch (error: any) {
      alert(`Errore salvataggio: ${error.message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Sei sicuro di voler eliminare questa configurazione?')) {
      return
    }

    try {
      await deleteAPIConfiguration(id)
      await loadConfigurations()
    } catch (error: any) {
      alert(`Errore eliminazione: ${error.message}`)
    }
  }

  const handleTest = async (id: string) => {
    try {
      setTesting(id)
      const result = await testAPIConfiguration(id)
      if (result.success) {
        alert('Test riuscito! La configurazione funziona.')
      } else {
        alert(`Test fallito: ${result.error}`)
      }
    } catch (error: any) {
      alert(`Errore test: ${error.message}`)
    } finally {
      setTesting(null)
    }
  }

  const resetForm = () => {
    setFormData({
      service_type: '',
      provider_name: '',
      api_key: '',
      config: {},
      is_default: false,
    })
    setShowAddForm(false)
    setEditingId(null)
  }

  const startEdit = (config: APIConfiguration) => {
    setFormData({
      service_type: config.service_type,
      provider_name: config.provider_name,
      api_key: '',
      config: config.config || {},
      is_default: config.is_default || false,
    })
    setEditingId(config.id || null)
    setShowAddForm(true)
  }

  const getProviderInfo = (serviceType: ServiceType) => {
    if (serviceType.startsWith('ai_')) {
      return [...AI_PROVIDERS, ...LOCAL_PROVIDERS].find(p => p.value === serviceType)
    }
    return WEATHER_PROVIDERS.find(p => p.value === serviceType)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <h2 className="text-lg md:text-xl font-bold text-gray-900 flex items-center gap-3">
          <Key size={24} />
          Configurazioni API
        </h2>
        <p className="text-gray-600">Caricamento configurazioni...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {loadError && <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{loadError} <button onClick={loadConfigurations} className="underline">Riprova</button></div>}
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h2 className="text-lg md:text-xl font-bold text-gray-900 flex items-center gap-3">
          <Key size={24} />
          Configurazioni API
        </h2>
        {!showAddForm && (
          <button
            onClick={() => setShowAddForm(true)}
            className="flex items-center gap-3 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <Plus size={20} />
            Aggiungi Configurazione
          </button>
        )}
      </div>

      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-relaxed text-emerald-950">
        <h3 className="flex items-center gap-2 text-base font-semibold"><Info size={18} />Scegli tu quale AI usare</h3>
        <p className="mt-2">Puoi usare la chiave API di qualsiasi servizio AI presente in elenco. Scegli un modello abilitato a leggere sia testo sia foto.</p>
        <p className="mt-2">OrtoMio prepara la richiesta. È il modello AI che scegli a interpretare la foto e generare la risposta. La qualità del risultato dipende anche dalla nitidezza della foto e dai dettagli che fornisci. Verifica le indicazioni in campo.</p>
        <p className="mt-2 text-xs">L’invio usa i crediti OrtoMio e può comportare costi sul tuo account AI. La scelta vale per la chat e le sue foto. Salute, diario e ricette richiedono Gemini.</p>
      </div>

      {/* Form Aggiunta/Modifica */}
      {showAddForm && (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 space-y-4">
          <h3 className="text-lg font-semibold text-gray-900">
            {editingId ? 'Modifica Configurazione' : 'Nuova Configurazione API'}
          </h3>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              1. Servizio
            </label>
            <select
              aria-label="Servizio" disabled={Boolean(editingId)}
              value={formData.service_type}
              onChange={(e) => {
                const serviceType = e.target.value as ServiceType
                const provider = getProviderInfo(serviceType)
                setFormData({
                  ...formData, service_type: serviceType, provider_name: provider?.label || '',
                  api_key: '', config: {},
                })
              }}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
            >
              <option value="">Scegli il servizio della tua chiave</option>
              <optgroup label="Servizi AI">
                {AI_PROVIDERS.map((provider) => (
                  <option key={provider.value} value={provider.value}>
                    {provider.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Altre integrazioni locali">
                {LOCAL_PROVIDERS.map(provider => <option key={provider.value} value={provider.value}>{provider.label}</option>)}
              </optgroup>
              <optgroup label="Servizi Meteo">
                {WEATHER_PROVIDERS.map((provider) => (
                  <option key={provider.value} value={provider.value}>
                    {provider.label}
                  </option>
                ))}
              </optgroup>
            </select>
            {formData.service_type && (
              <p className="text-xs text-gray-500 mt-1">
                {getProviderInfo(formData.service_type as ServiceType)?.description}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="personal-key" className="block text-sm font-medium text-gray-700 mb-1">
              2. Chiave API {['weather_openmeteo', 'ai_ollama', 'ai_local'].includes(formData.service_type) ? '(facoltativa)' : '*'}
            </label>
            <input
              id="personal-key" autoComplete="off" type="password"
              value={formData.api_key}
              onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
              placeholder={editingId ? 'Lascia vuoto per conservare la chiave salvata' : 'Incolla solo la chiave API'}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
            />
            <p className="text-xs text-gray-500 mt-1">
              La chiave sarà salvata in modo sicuro e utilizzata solo per le tue richieste.
            </p>
          </div>

          {/* Configurazioni aggiuntive per AI */}
          {formData.service_type.startsWith('ai_') && (
            <div className="space-y-3 border-t border-gray-200 pt-4">

              
              {nvidia ? <div>
                <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="nvidia-model">3. Modello per testo e foto</label>
                <select id="nvidia-model" disabled={!catalog} value={validChoice ? selectedModel : ''}
                  onChange={event => setFormData({...formData, config: {...formData.config, model: event.target.value}})}
                  className="w-full rounded-lg border border-gray-300 p-3">
                  <option value="">{catalog ? 'Scegli un modello' : 'Carico il catalogo NVIDIA…'}</option>
                  {catalog?.models.map(model => <option key={model.id} value={model.id}>{model.label}</option>)}
                </select>
                {catalog && !catalog.live && <p className="text-xs text-amber-800">Catalogo NVIDIA non raggiungibile. Mostro i modelli verificati in precedenza.</p>}
                {catalog && !catalog.models.length && <p role="alert">Nessun modello verificato disponibile al momento.</p>}
                {catalog && selectedModel && !validChoice && <p role="alert" className="text-sm text-amber-800">Il nome salvato non è in elenco. Scegli un modello per aggiornare la configurazione.</p>}
                <p className="mt-2 break-all text-xs text-gray-600">{validChoice ? selectedModel : 'OrtoMio inserisce il codice completo. L’accesso dipende dal tuo account NVIDIA.'}</p>
              </div> : (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  3. Nome del modello
                </label>
                <input
                  type="text"
                  value={formData.config.model || ''}
                  onChange={(e) => setFormData({
                    ...formData,
                    config: { ...formData.config, model: e.target.value }
                  })}
                  aria-label="Nome del modello" placeholder="Copia il nome esatto dal servizio AI"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                />
              </div>
              )}

              {(formData.service_type === 'ai_ollama' || formData.service_type === 'ai_local') && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Base URL
                  </label>
                  <input
                    type="text"
                    value={formData.config.base_url || ''}
                    onChange={(e) => setFormData({
                      ...formData,
                      config: { ...formData.config, base_url: e.target.value }
                    })}
                    placeholder="es. http://localhost:11434"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                  />
                </div>
              )}
            </div>
          )}

          {!isChatProvider(formData.service_type) && formData.service_type && <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="is_default"
              checked={formData.is_default}
              onChange={(e) => setFormData({ ...formData, is_default: e.target.checked })}
              className="w-4 h-4 text-green-600 rounded"
            />
            <label htmlFor="is_default" className="text-sm text-gray-700">
              Usa come provider di default per questo tipo servizio
            </label>
          </div>}

          <div className="flex gap-3">
            <button
              onClick={handleSave}
              disabled={saving || (nvidia && !validChoice)}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              {saving ? 'Salvataggio...' : editingId ? 'Aggiorna' : 'Salva'}
            </button>
            <button
              onClick={resetForm}
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
            >
              Annulla
            </button>
          </div>
        </div>
      )}

      {/* Lista Configurazioni */}
      <div className="space-y-4">
        {configurations.length === 0 ? (
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 text-center">
            <p className="text-gray-600 mb-2">Nessuna configurazione API salvata</p>
            <p className="text-sm text-gray-500">
              Aggiungi una configurazione per usare servizi AI o meteo personalizzati
            </p>
          </div>
        ) : (
          configurations.map((config) => {
            const providerInfo = getProviderInfo(config.service_type)
            return (
              <div
                key={config.id}
                className="bg-white border border-gray-200 rounded-lg p-4 space-y-3"
              >
                <div className="flex flex-wrap gap-2 items-start justify-between">
                  <div className="min-w-0 flex-auto break-words">
                    <div className="flex items-center gap-3 mb-1">
                      <h4 className="font-semibold text-gray-900">{config.provider_name}</h4>
                      {config.is_default && (
                        <span className="px-2 py-1 text-xs bg-green-100 text-green-800 rounded">
                          Default
                        </span>
                      )}
                      {!config.is_active && (
                        <span className="px-2 py-1 text-xs bg-gray-100 text-gray-600 rounded">
                          Inattiva
                        </span>
                      )}
                    </div>
                    <p className="break-all text-sm text-gray-600">
                      {providerInfo?.label || config.service_type}
                    </p>
                    {config.config?.model && (
                      <p className="break-all text-xs text-gray-500 mt-1">
                        {config.service_type === 'ai_nvidia' && !isNvidiaId(config.config.model)
                          ? <button className="font-semibold text-amber-800 underline" onClick={() => startEdit(config)}>Nome non valido · Scegli modello NVIDIA</button>
                          : <>Modello: {config.config.model}</>}
                      </p>
                    )}
                    {config.last_error && (
                      <div className="flex items-center gap-3 mt-2 text-xs text-red-600">
                        <AlertCircle size={14} />
                        <span>Ultimo errore: {config.last_error}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => handleTest(config.id!)}
                      disabled={testing === config.id}
                      className="p-3 text-blue-600 hover:bg-blue-50 rounded-lg disabled:opacity-50"
                      title="Testa configurazione"
                    >
                      {testing === config.id ? (
                        <TestTube size={18} className="animate-pulse" />
                      ) : (
                        <TestTube size={18} />
                      )}
                    </button>
                    <button
                      onClick={() => startEdit(config)}
                      className="p-3 text-gray-600 hover:bg-gray-50 rounded-lg"
                      title="Modifica"
                    >
                      <Key size={18} />
                    </button>
                    <button
                      onClick={() => handleDelete(config.id!)}
                      className="p-3 text-red-600 hover:bg-red-50 rounded-lg"
                      title="Elimina"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

