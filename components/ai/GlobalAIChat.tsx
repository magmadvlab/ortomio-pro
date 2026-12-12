/**
 * Global AI Chat - Chat AI Globale
 * Chat AI accessibile da tutta l'app per domande generali
 */

'use client'

import React, { useState, useRef, useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { CREDIT_COSTS } from '@/lib/credits'
import { chatProviders, type ChatProvider } from '@/lib/ai/personalProviders'
import { getUserAPIConfigurations } from '@/services/apiConfigurationService'
import { assessPlantImage, preparePlantJpeg } from '@/services/plantPhotoObservationService'
import { Camera, ImagePlus, KeyRound, Bot, Send, Loader2, MessageCircle, X, Sparkles, Lightbulb, Minimize2, Maximize2 } from 'lucide-react'
import { UI_LAYERS } from '@/components/shared/uiLayers'

interface ChatMessage {
  id: string
  type: 'user' | 'ai'
  content: string
  timestamp: Date
  photo?: string
  suggestions?: string[]
}

type GlobalChatRouteContext = {
  type: 'director-context'
  scope: {
    primaryScope: 'site'
    route: string
    module: string
  }
  summary: string
  routingHints: Array<{ label: string; route: string }>
}

type RouteModuleHint = {
  match: string
  module: string
  label: string
  routingHints: Array<{ label: string; route: string }>
}

type ChatErrorPayload = {
  error?: string
  message?: string
}

const chatRecoverySuggestions = [
  'Riprova tra poco',
  'Riformula la domanda',
  'Apri il modulo più adatto',
]

const creditRecoverySuggestions = [
  'Controlla i credits AI',
  'Riformula la domanda',
  'Usa una domanda più specifica',
]

const routeModuleHints: RouteModuleHint[] = [
  {
    match: '/app/planner',
    module: 'planner',
    label: 'Planner operativo',
    routingHints: [
      { label: 'Rivedi attività pianificate', route: '/app/planner' },
      { label: 'Suggerimenti AI', route: '/app/planner?tab=ai-suggestions' },
      { label: 'Controlla stato salute', route: '/app/health' },
    ],
  },
  {
    match: '/app/health',
    module: 'health',
    label: 'Salute piante',
    routingHints: [
      { label: 'Apri salute piante', route: '/app/health' },
      { label: 'Trasforma in attività', route: '/app/planner' },
    ],
  },
  {
    match: '/app/irrigation',
    module: 'irrigation',
    label: 'Irrigazione',
    routingHints: [
      { label: 'Apri irrigazione', route: '/app/irrigation' },
      { label: 'Pianifica intervento', route: '/app/planner' },
    ],
  },
  {
    match: '/app/nutrition',
    module: 'nutrition',
    label: 'Nutrizione',
    routingHints: [
      { label: 'Apri nutrizione', route: '/app/nutrition' },
      { label: 'Pianifica concimazione', route: '/app/planner' },
    ],
  },
  {
    match: '/app/mechanical-work',
    module: 'mechanical-work',
    label: 'Lavori meccanici',
    routingHints: [
      { label: 'Apri lavori meccanici', route: '/app/mechanical-work' },
      { label: 'Pianifica lavorazione', route: '/app/planner' },
    ],
  },
  {
    match: '/app/harvest',
    module: 'harvest',
    label: 'Raccolta e maturazione',
    routingHints: [
      { label: 'Apri raccolta', route: '/app/harvest' },
      { label: 'Pianifica raccolta', route: '/app/planner' },
    ],
  },
  {
    match: '/app/farm',
    module: 'ai-predictions',
    label: 'Previsioni AI',
    routingHints: [
      { label: 'Apri previsioni AI', route: '/app/farm?tab=predictions' },
      { label: 'Valuta attività', route: '/app/planner' },
    ],
  },
]

const defaultRouteModuleHint: Omit<RouteModuleHint, 'match'> = {
  module: 'app',
  label: 'Applicazione OrtoMio',
  routingHints: [
    { label: 'Apri Planner', route: '/app/planner' },
    { label: 'Controlla salute piante', route: '/app/health' },
    { label: 'Controlla irrigazione', route: '/app/irrigation' },
  ],
}

const buildGlobalChatContext = (pathname?: string | null): GlobalChatRouteContext => {
  const route = pathname || '/app'
  const routeModule = routeModuleHints.find((hint) => route.startsWith(hint.match)) || defaultRouteModuleHint

  return {
    type: 'director-context',
    scope: {
      primaryScope: 'site',
      route,
      module: routeModule.module,
    },
    summary: `L'utente sta usando il modulo ${routeModule.label}. Usa questo dato solo per orientare la risposta e proporre passaggi espliciti, senza assumere accesso a dati non inviati.`,
    routingHints: routeModule.routingHints,
  }
}

export default function GlobalAIChat({ initiallyOpen = false, paused = false, onSettings }: { paused?: boolean; initiallyOpen?: boolean; onSettings?: () => void }) {
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(initiallyOpen)
  const [isMinimized, setIsMinimized] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      type: 'ai',
      content: 'Ciao! Scrivi una domanda o allega una foto della pianta. Per salvare la foto nel Quaderno usa Foto AI nella sezione Salute.',
      timestamp: new Date(),
      suggestions: [
        'Come curare le piante malate?',
        'Quando seminare i pomodori?',
        'Come preparare il terreno?',
        'Quali piante coltivare in inverno?',
        'Come fare il compost?',
        'Problemi con i parassiti'
      ]
    }
  ])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [photo, setPhoto] = useState('')
  const [preparing, setPreparing] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [keyState, setKeyState] = useState<'loading' | 'missing' | 'active' | 'error' | 'login' | 'profile'>('loading')
  const [provider, setProvider] = useState<ChatProvider>('ai_gemini')
  const [available, setAvailable] = useState<ChatProvider[]>([])
  const gallery = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isOpen || isMinimized || paused) return
    let current = true
    setKeyState('loading')
    setPhotoError('')
    getUserAPIConfigurations().then(configs => {
      if (!current) return
      const enabled = (Object.keys(chatProviders) as ChatProvider[]).filter(id =>
        configs.some(config => config.service_type === id && config.is_active && config.has_api_key))
      setAvailable(enabled)
      if (enabled.length) setProvider(previous => enabled.includes(previous) ? previous : enabled[0])
      setKeyState(enabled.length ? 'active' : 'missing')
    }).catch(error => {
      if (current) setKeyState(error.status === 401 ? 'login' : error.status === 404 ? 'profile' : 'error')
    })
    return () => { current = false }
  }, [isOpen, isMinimized, pathname, paused])

  const selectPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setPhotoError('')
    setPhoto('')
    if (!file.type.startsWith('image/') || file.size > 15 * 1024 * 1024) {
      setPhotoError('Scegli una foto fino a 15 MB.')
      return
    }
    setPreparing(true)
    try {
      setPhoto(await preparePlantJpeg(file))
    } catch {
      setPhotoError('Foto non leggibile. Prova con un JPEG o PNG.')
    } finally {
      setPreparing(false)
    }
  }

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  useEffect(() => {
    if (isOpen && !isMinimized && inputRef.current) {
      inputRef.current.focus()
    }
  }, [isOpen, isMinimized])

  const handleSendMessage = async (message?: string) => {
    const messageText = message || inputValue.trim() || (photo ? 'Controlla lo stato di salute della pianta.' : '')
    if (!messageText || isLoading || preparing || keyState !== 'active' || (message && photo)) return

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      type: 'user',
      content: messageText,
      photo,
      timestamp: new Date()
    }

    setPhotoError('')
    setMessages(prev => [...prev, userMessage])
    setInputValue('')
    setIsLoading(true)

    try {
      if (photo) {
        try {
          const report = await assessPlantImage(photo, 'Pianta in foto', messageText, provider)
          const content = [
            report.observation,
            ...report.hypotheses.map(item => 'Possibile causa · ' + item.cause + '\n' + item.check),
            'Prossimo controllo · ' + report.followUp,
          ].join('\n\n')
          setMessages(prev => [...prev, { id: crypto.randomUUID(), type: 'ai', timestamp: new Date(), content }])
          setPhoto('')
        } catch (error) {
          setMessages(prev => prev.filter(item => item.id !== userMessage.id))
          setInputValue(messageText)
          setPhotoError(error instanceof Error && error.name === 'PhotoRequestError' ? error.message : 'Analisi non completata. Controlla la foto e riprova.')
        }
        return
      }
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          provider,
          message: messageText,
          context: buildGlobalChatContext(pathname),
        }),
      })

      if (!response.ok) {
        const errorPayload = await response.json().catch(() => null) as ChatErrorPayload | null
        const aiMessage: ChatMessage = {
          id: (Date.now() + 1).toString(),
          type: 'ai',
          content: buildChatErrorMessage(response.status, errorPayload),
          timestamp: new Date(),
          suggestions: errorPayload?.error === 'insufficient_credits'
            ? creditRecoverySuggestions
            : chatRecoverySuggestions,
        }

        setMessages(prev => [...prev, aiMessage])
        return
      }

      const payload = await response.json()
      const aiResponse = {
        content: appendCreditsHint(payload.reply, payload.creditsRemaining),
        suggestions: buildFallbackResponse(messageText).suggestions,
      }
      
      const aiMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        type: 'ai',
        content: aiResponse.content,
        timestamp: new Date(),
        suggestions: aiResponse.suggestions
      }

      setMessages(prev => [...prev, aiMessage])
    } catch (error) {
      console.error('GlobalAIChat error:', error)
      const errorMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        type: 'ai',
        content: '⚠️ La connessione al motore AI non è disponibile in questo momento. Nessuna risposta AI è stata generata. Riprova tra poco.',
        timestamp: new Date(),
        suggestions: chatRecoverySuggestions
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const buildFallbackResponse = (question: string) => {
    const lowerQuestion = question.toLowerCase()
    
    // Risposte intelligenti basate sulla domanda
    if (lowerQuestion.includes('malat') || lowerQuestion.includes('malattie') || lowerQuestion.includes('fungh')) {
      return {
        content: `🌿 **Diagnosi e Cura Malattie delle Piante:**

**Malattie Comuni Invernali:**
• **Peronospora**: Macchie gialle su foglie → Trattare con rame
• **Oidio**: Patina bianca → Bicarbonato di potassio
• **Marciume radicale**: Eccesso acqua → Ridurre irrigazione
• **Ruggine**: Macchie arancioni → Fungicida specifico

**Prevenzione:**
• Rotazione colture ogni 3-4 anni
• Evitare ristagni d'acqua
• Distanziare bene le piante
• Trattamenti preventivi con rame in inverno

**Quando Intervenire:**
• Ai primi sintomi per efficacia massima
• Mattina presto o sera per evitare stress
• Mai su piante bagnate dalla pioggia`,
        suggestions: [
          'Come riconoscere la peronospora?',
          'Trattamenti naturali per funghi',
          'Prevenzione malattie in serra',
          'Quando usare il rame?'
        ]
      }
    }

    if (lowerQuestion.includes('pomodor') || lowerQuestion.includes('tomat')) {
      return {
        content: `🍅 **Guida Completa Pomodori - Gennaio 2026:**

**Calendario Semine:**
• **Ora (Gennaio)**: Semina in serra riscaldata
• **Febbraio**: Semina in semenzaio protetto
• **Marzo**: Trapianto in serra fredda
• **Aprile-Maggio**: Trapianto in pieno campo

**Varietà Consigliate:**
• **San Marzano**: Salse, conserve (indeterminato)
• **Cuore di Bue**: Insalate, grandi (indeterminato)
• **Ciliegino**: Continuo, resistente (indeterminato)
• **Roma**: Universale, produttivo (determinato)

**Cure Essenziali:**
• Temperatura minima: 15°C notturna
• Supporti alti (2m) per indeterminati
• Irrigazione regolare ma non eccessiva
• Potatura femminelle settimanale`,
        suggestions: [
          'Come potare i pomodori?',
          'Malattie comuni pomodori',
          'Varietà resistenti malattie',
          'Quando raccogliere pomodori?'
        ]
      }
    }

    if (lowerQuestion.includes('terreno') || lowerQuestion.includes('suolo') || lowerQuestion.includes('preparar')) {
      return {
        content: `🌱 **Preparazione Terreno - Gennaio 2026:**

**Lavorazioni Invernali:**
• **Vangatura profonda**: 30-40cm quando non gela
• **Incorporare letame**: 3-4 kg/m² ben maturo
• **Correzione pH**: Calce se acido, zolfo se basico
• **Drenaggio**: Aggiungere sabbia se argilloso

**Ammendanti Organici:**
• **Compost maturo**: 2-3 kg/m²
• **Letame bovino**: 4-5 kg/m² (autunno)
• **Humus di lombrico**: 1 kg/m² (sempre)
• **Cenere di legna**: 100g/m² (se pH basso)

**Test del Terreno:**
• **pH ideale**: 6.0-7.0 per la maggior parte
• **Drenaggio**: Scavare buca, riempire d'acqua
• **Struttura**: Pugno di terra umida deve sbriciolarsi`,
        suggestions: [
          'Come fare il compost?',
          'Test pH del terreno',
          'Migliorare terreno argilloso',
          'Quando concimare?'
        ]
      }
    }

    if (lowerQuestion.includes('inverno') || lowerQuestion.includes('gennaio') || lowerQuestion.includes('freddo')) {
      return {
        content: `❄️ **Coltivazioni Invernali - Gennaio 2026:**

**Cosa Seminare Ora:**
• **In serra**: Lattuga, spinaci, rucola, ravanelli
• **Semenzaio**: Pomodori, peperoni, melanzane (fine mese)
• **Pieno campo**: Fave, piselli (zone miti)
• **Aromatiche**: Prezzemolo, coriandolo (protetto)

**Protezioni dal Freddo:**
• **Tunnel**: Tessuto non tessuto su archetti
• **Pacciamatura**: Paglia, foglie secche
• **Serra fredda**: Per anticipare semine
• **Campane**: Bottiglie di plastica per singole piante

**Manutenzioni:**
• Potatura alberi da frutto (senza foglie)
• Pulizia attrezzi e serra
• Pianificazione rotazioni
• Ordine semi per primavera`,
        suggestions: [
          'Proteggere piante dal gelo',
          'Potatura alberi da frutto',
          'Serra fai da te',
          'Pianificare rotazioni'
        ]
      }
    }

    if (lowerQuestion.includes('parassit') || lowerQuestion.includes('insett') || lowerQuestion.includes('afid')) {
      return {
        content: `🐛 **Controllo Parassiti Naturale:**

**Parassiti Comuni Inverno:**
• **Afidi**: Sapone di Marsiglia diluito
• **Cocciniglia**: Alcool denaturato con cotton fioc
• **Lumache**: Trappole birra, cenere, gusci uovo
• **Topi**: Trappole, piante repellenti (menta)

**Trattamenti Naturali:**
• **Olio di Neem**: Insetticida naturale polivalente
• **Macerato ortica**: Afidi e rinforzo piante
• **Sapone molle**: Afidi, cocciniglie, acari
• **Bacillus thuringiensis**: Bruchi e larve

**Prevenzione:**
• Piante compagne repellenti (basilico, tagete)
• Biodiversità: attirare predatori naturali
• Controlli regolari settimanali
• Rimozione foglie malate`,
        suggestions: [
          'Ricetta macerato di ortica',
          'Piante che allontanano insetti',
          'Trappole naturali lumache',
          'Quando usare olio di Neem?'
        ]
      }
    }

    // Risposta generica intelligente
    return {
      content: `🤖 **Assistente AI OrtoMio:**

Ho analizzato la tua domanda "${question}" e sono qui per aiutarti con qualsiasi aspetto dell'agricoltura e giardinaggio!

**Posso aiutarti con:**
• 🌱 Semine e trapianti stagionali
• 🌿 Diagnosi malattie e parassiti
• 💧 Irrigazione e nutrizione
• 🌡️ Protezione dal freddo/caldo
• 📅 Pianificazione colture
• 🔄 Rotazioni e consociazioni
• 🧪 Preparazione terreno
• 🍅 Guide specifiche per ogni pianta

**Esempi di domande:**
"Come curare la peronospora del pomodoro?"
"Quando seminare le melanzane?"
"Come preparare il terreno per l'orto?"

Fai pure la tua domanda specifica!`,
      suggestions: [
        'Malattie delle piante',
        'Calendario semine',
        'Preparazione terreno',
        'Controllo parassiti',
        'Coltivazioni invernali',
        'Consigli per principianti'
      ]
    }
  }

  const buildChatErrorMessage = (status: number, payload?: ChatErrorPayload | null) => {
    if (payload?.error === 'insufficient_credits') {
      return '⚠️ Credits AI insufficienti per usare la chat globale. Ricarica i credits oppure riprova quando disponibili.'
    }

    if (status === 401 || status === 403) {
      return '⚠️ Questa chat AI richiede un accesso autorizzato con piano compatibile.'
    }

    if (payload?.error === 'message_required' || status === 400) {
      return '⚠️ Inserisci una domanda valida prima di inviare la richiesta alla chat AI.'
    }

    if (status >= 500) {
      return payload?.message || '⚠️ Il motore AI ha restituito un errore temporaneo. Nessuna risposta AI è stata generata. Riprova tra poco.'
    }

    return payload?.message || '⚠️ La richiesta alla chat AI non è andata a buon fine. Nessuna risposta AI è stata generata.'
  }

  const appendCreditsHint = (reply?: string, creditsRemaining?: number) => {
    if (!reply) {
      return '⚠️ La chat AI non ha restituito contenuto.'
    }

    if (typeof creditsRemaining === 'number') {
      return `${reply}\n\n_Credits AI rimanenti: ${creditsRemaining}_`
    }

    return reply
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 bg-gradient-to-r from-green-600 to-blue-600 text-white p-4 rounded-full shadow-lg hover:shadow-xl transition-all duration-200 group animate-pulse"
        style={{ zIndex: UI_LAYERS.floatingChat }}
        title="Apri Chat AI - Fai qualsiasi domanda!"
      >
        <MessageCircle size={24} />
        <div className="absolute -top-2 -right-2 bg-red-500 text-white text-xs rounded-full w-6 h-6 flex items-center justify-center animate-bounce">
          <Bot size={12} />
        </div>
        <div className="absolute -top-12 right-0 bg-black text-white text-xs px-3 py-1 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
          Fai una domanda all'AI! 🤖
        </div>
      </button>
    )
  }

  return (
    <div
      className={`fixed bottom-6 right-6 bg-white rounded-xl shadow-2xl border border-gray-200 flex flex-col transition-all duration-300 ${
      isMinimized 
        ? 'w-80 max-w-[calc(100vw-2rem)] min-h-16'
        : 'w-96 h-[600px] max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-2rem)]'
      }`}
      style={{ zIndex: UI_LAYERS.floatingChat }}
    >
      {/* Header */}
      <div className="bg-gradient-to-r from-green-600 to-blue-600 text-white p-4 rounded-t-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-white/20 p-2 rounded-lg">
            <Bot size={20} />
          </div>
          <div>
            <h3 className="font-semibold">Assistente AI OrtoMio</h3>
            {!isMinimized && <p className="text-xs opacity-90">Domande e foto delle piante</p>}
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setIsMinimized(!isMinimized)}
            className="text-white/80 hover:text-white transition-colors p-1"
            title={isMinimized ? "Espandi" : "Minimizza"}
          >
            {isMinimized ? <Maximize2 size={16} /> : <Minimize2 size={16} />}
          </button>
          <button
            onClick={() => setIsOpen(false)}
            className="text-white/80 hover:text-white transition-colors p-1"
            title="Chiudi"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {!isMinimized && (
        <>
          <div className="flex items-center justify-between gap-1 border-b bg-green-50 px-3 text-xs text-green-900">
          {available.length > 1 && keyState === 'active' && <select aria-label="Provider AI" value={provider}
            disabled={isLoading} onChange={event => {setProvider(event.target.value as ChatProvider); setPhotoError('')}}
            className="rounded border bg-white px-1 py-2 font-semibold">
            {available.map(id => <option key={id} value={id}>{chatProviders[id]}</option>)}
          </select>}
          <a href={keyState === 'login' ? '/auth?redirect=/app/settings%3Fsection%3Dapikeys' : '/app/settings?section=apikeys'}
            onClick={onSettings ? event => {event.preventDefault(); onSettings()} : undefined} className="flex items-center gap-2 py-3 text-xs font-semibold text-green-900">
            <KeyRound size={16} />
            {keyState === 'active' ? (available.length > 1 ? 'Gestisci chiavi API' : chatProviders[provider] + ' · Gestisci chiave API') :
              keyState === 'loading' ? 'Verifica chiavi AI…' :
              keyState === 'login' ? 'Accedi per usare la chat e le foto' :
              keyState === 'profile' ? 'Profilo mancante · Verifica il tuo account' :
              keyState === 'error' ? 'Verifica non riuscita · Apri impostazioni API' :
              'Collega la tua AI per inviare'}
          </a>
          </div>
          {/* Messages */}
          <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[80%] p-3 rounded-lg ${
                    message.type === 'user'
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-100 text-gray-900'
                  }`}
                >
                  {message.type === 'ai' && (
                    <div className="flex items-center gap-2 mb-2">
                      <Bot size={16} className="text-green-600" />
                      <span className="text-xs font-medium text-green-600">AI OrtoMio</span>
                    </div>
                  )}
                  
                  {message.photo && <img src={message.photo} alt="Pianta inviata" className="mb-2 max-h-36 rounded-lg" />}
                  <div className="break-words whitespace-pre-wrap text-sm leading-relaxed">
                    {message.content}
                  </div>
                  
                  {message.suggestions && !photo && keyState === 'active' && (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs font-medium text-gray-600 flex items-center gap-1">
                        <Lightbulb size={12} />
                        Domande suggerite:
                      </p>
                      {message.suggestions.map((suggestion, index) => (
                        <button
                          key={index}
                          onClick={() => handleSendMessage(suggestion)}
                          className="block w-full text-left text-xs bg-white border border-gray-200 rounded-lg p-2 hover:bg-gray-50 transition-colors"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                  
                  <div suppressHydrationWarning className="text-xs opacity-60 mt-2">
                    {message.timestamp.toLocaleTimeString('it-IT', { 
                      hour: '2-digit', 
                      minute: '2-digit' 
                    })}
                  </div>
                </div>
              </div>
            ))}
            
            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-gray-100 text-gray-900 p-3 rounded-lg max-w-[80%]">
                  <div className="flex items-center gap-2">
                    <Bot size={16} className="text-green-600" />
                    <span className="text-xs font-medium text-green-600">AI OrtoMio</span>
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <Loader2 size={16} className="animate-spin text-green-600" />
                    <span className="text-sm">Sto pensando...</span>
                  </div>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="border-t border-gray-200 p-3">
            <div className="mb-2 flex items-center justify-between gap-1 text-xs font-medium text-green-800">
              <input ref={gallery} hidden type="file" accept="image/*" onChange={selectPhoto} />
              <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={selectPhoto} />
              <button type="button" disabled={preparing || isLoading} onClick={() => gallery.current?.click()} className="flex items-center gap-1 rounded-lg bg-green-50 px-2 py-3"><ImagePlus size={16}/>Allega foto</button>
              <button type="button" disabled={preparing || isLoading} onClick={() => camera.current?.click()} className="flex items-center gap-1 rounded-lg bg-green-50 px-2 py-3"><Camera size={16}/>Scatta</button>
              <a href="/app/health" className="underline">Salute</a>
            </div>
            {preparing && <p role="status">Preparo la foto…</p>}
            {photoError && <p role="alert" className="mb-2 text-xs text-red-700">{photoError}</p>}
            {photo && !isLoading && <div className="mb-2 flex items-center gap-2 text-xs text-gray-700">
              <img src={photo} alt="Anteprima foto" className="h-14 w-14 rounded-lg object-cover" />
              <span>Con Invia condividi la foto con {keyState === 'active' ? chatProviders[provider] : 'il provider selezionato'}. Non viene salvata nel Quaderno.</span>
              <button type="button" aria-label="Rimuovi foto" onClick={() => {setPhoto(''); setPhotoError('')}}><X size={20}/></button>
            </div>}
            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                aria-label="Domanda per l’assistente" placeholder={photo ? "Pianta e sintomi (facoltativo)" : "Fai una domanda…"}
                className="min-w-0 flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent text-sm"
                disabled={isLoading}
              />
              <button
                onClick={() => handleSendMessage()}
                aria-label={photo ? 'Invia foto' : 'Invia domanda'}
                disabled={(!inputValue.trim() && !photo) || isLoading || preparing || keyState !== 'active'}
                className="bg-green-600 text-white p-2 rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Send size={16} />
              </button>
            </div>
            
            <div className="flex items-center gap-2 mt-2 text-xs text-gray-500">
              <Sparkles size={12} />
              <span>{photo ? 'Analisi foto · ' + CREDIT_COSTS.advanced_analysis + ' crediti' : 'Chat · ' + CREDIT_COSTS.chat + ' credito'} · Piano Plus o Pro</span>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
