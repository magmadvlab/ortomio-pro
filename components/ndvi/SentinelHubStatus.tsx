import React, { useState, useEffect, useCallback } from 'react';
import { Satellite, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import type { Garden } from '@/types';

interface SentinelHubStatusProps {
  garden: Garden;
  onStatusChange?: (connected: boolean) => void;
}

const SentinelHubStatus: React.FC<SentinelHubStatusProps> = ({ garden, onStatusChange }) => {
  const [status, setStatus] = useState<'checking' | 'connected' | 'error'>('checking');
  const [lastCheck, setLastCheck] = useState<Date | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const checkConnection = useCallback(async () => {
    setStatus('checking');
    try {
      if (!garden.coordinates) {
        setStatus('error');
        setErrorMessage('Coordinate del terreno mancanti. impossibile richiedere un dato satellitare reale.');
        onStatusChange?.(false);
        return;
      }
      const response = await fetch('/api/ndvi/sentinel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          gardenId: garden.id,
          bbox: {
            north: garden.coordinates.latitude + 0.001,
            south: garden.coordinates.latitude - 0.001,
            east: garden.coordinates.longitude + 0.001,
            west: garden.coordinates.longitude - 0.001
          },
          dateFrom: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          dateTo: new Date().toISOString().split('T')[0],
          cloudCoverage: 20
        })
      });

      const data = await response.json();
      
      if (response.ok && data.sourceKind === 'real' && data.status === 'available') {
        setStatus('connected');
        setErrorMessage('');
        onStatusChange?.(true);
      } else {
        const messages = new Map([
          ['sentinel_credentials_unavailable', 'Servizio satellitare non configurato.'],
          ['sentinel_auth_failed', 'Autenticazione satellitare non riuscita.'],
          ['sentinel_statistics_failed', 'Il servizio satellitare non ha restituito le statistiche.'],
          ['no_valid_satellite_pixels', 'Nessun pixel valido nel periodo richiesto.'],
          ['ndvi_persistence_failed', 'Impossibile salvare la misura nello storico.'],
          ['invalid_bbox', 'Verifica le coordinate del terreno.'],
        ])
        setStatus('error');
        setErrorMessage(messages.get(data.error) ?? (data.status === 'insufficient_data'
          ? 'Copertura di pixel validi insufficiente. Prova un altro periodo.'
          : 'Richiesta satellitare non riuscita. Riprova più tardi.'));
        onStatusChange?.(false);
      }

      setLastCheck(new Date());
    } catch {
      setStatus('error');
      setErrorMessage('Servizio satellitare non raggiungibile.');
      setLastCheck(new Date());
      onStatusChange?.(false);
    }
  }, [garden.coordinates, garden.id, onStatusChange]);

  useEffect(() => {
    checkConnection();
  }, [checkConnection]);

  const getStatusConfig = () => {
    switch (status) {
      case 'checking':
        return {
          icon: Loader2,
          color: 'text-blue-600',
          bgColor: 'bg-blue-50',
          borderColor: 'border-blue-200',
          label: 'Verifica connessione...',
          description: 'Test API Sentinel Hub in corso'
        };
      case 'connected':
        return {
          icon: CheckCircle,
          color: 'text-green-600',
          bgColor: 'bg-green-50',
          borderColor: 'border-green-200',
          label: 'Connesso a Sentinel Hub',
          description: 'Dati satellitari reali disponibili'
        };
      case 'error':
        return {
          icon: AlertCircle,
          color: 'text-red-600',
          bgColor: 'bg-red-50',
          borderColor: 'border-red-200',
          label: 'Dati satellitari non disponibili',
          description: 'Controlla il dettaglio della richiesta'
        };
      default:
        return {
          icon: AlertCircle,
          color: 'text-gray-600',
          bgColor: 'bg-gray-50',
          borderColor: 'border-gray-200',
          label: 'Stato Sconosciuto',
          description: 'Riprova la connessione'
        };
    }
  };

  const config = getStatusConfig();
  const Icon = config.icon;

  return (
    <div className={`p-4 rounded-lg border ${config.bgColor} ${config.borderColor}`}>
      <div className="flex items-start gap-3">
        <div className={`w-8 h-8 rounded-lg ${config.bgColor} flex items-center justify-center flex-shrink-0`}>
          <Icon 
            className={`w-5 h-5 ${config.color} ${status === 'checking' ? 'animate-spin' : ''}`} 
          />
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-1">
            <h4 className={`font-semibold ${config.color}`}>
              {config.label}
            </h4>
            {lastCheck && (
              <button
                onClick={checkConnection}
                className={`text-xs ${config.color} hover:underline`}
                disabled={status === 'checking'}
              >
                Ricontrolla
              </button>
            )}
          </div>
          
          <p className={`text-sm ${config.color.replace('600', '700')}`}>
            {config.description}
          </p>
          
          {errorMessage && status === 'error' && (
            <p className="text-xs text-red-600 mt-2 font-mono">
              {errorMessage}
            </p>
          )}
          
          {lastCheck && (
            <p className="text-xs text-gray-500 mt-2">
              Ultimo controllo: {lastCheck.toLocaleTimeString('it-IT')}
            </p>
          )}
        </div>
      </div>

      {/* Info aggiuntiva per connessione attiva */}
      {status === 'connected' && (
        <div className="mt-3 pt-3 border-t border-green-200">
          <div className="flex items-start gap-3">
            <Satellite className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
            <div className="text-xs text-green-700">
              <p className="font-medium mb-1">Sentinel-2 ESA Attivo</p>
              <p>Risoluzione: 10m • Aggiornamento: ogni 5 giorni • Copertura: globale</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SentinelHubStatus;
