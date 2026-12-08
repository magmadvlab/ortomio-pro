/**
 * Weather + Lunar Widget Component
 * Unified widget showing weather forecast and lunar phase with practical advice
 * Combines meteorological data with traditional lunar farming wisdom
 */

import React, { useState, useEffect, useCallback } from 'react';
import { WeatherAlert, getWeatherForecast7Days, generateWeatherAlerts } from '@/services/weatherService';
import { cacheForecast, getCachedForecast, normalizeForecastList } from '@/services/weatherCacheService';
import { calculateMoonPhase } from '@/logic/lunarCalendar';
import { LivingWeather, moonFractionFromDays, weatherSceneFromCode } from '@/components/living';
import { useTier } from '@/packages/core/hooks/useTier';
import { Garden } from '../types';
import { normalizeGeoCoordinates } from '@/utils/coordinates';
import {
  Cloud, CloudRain, Sun, Snowflake, ThermometerSun, Droplets, Wind,
  AlertTriangle, Loader2, MapPin, Moon, Lightbulb, Calendar
} from 'lucide-react';
import { getLocationInfo, formatLocationForDisplay } from '@/services/geocodingService';

interface WeatherLunarWidgetProps {
  compact?: boolean;
  latitude: number;
  longitude: number;
  activePlants?: Array<{ plantName: string; minTemp?: number }>;
  gardens?: Garden[];
  onForecast?: (data: { latitude: number; longitude: number; code: number; date: string } | null) => void;
  onAlertsChange?: (alerts: WeatherAlert[]) => void;
}

interface LunarAdvice {
  phase: string;
  phaseIcon: string;
  description: string;
  goodFor: string[];
  avoidFor: string[];
  todayAdvice: string;
}

// Extended weather forecast interface for the widget
interface ExtendedWeatherForecast {
  date: string;
  temp: number;
  code: number;
  rainForecastMm: number;
  windSpeed: number;
  humidity: number;
}

const WeatherLunarWidget: React.FC<WeatherLunarWidgetProps> = ({
  latitude,
  longitude,
  activePlants = [],
  gardens = [],
  compact,
  onAlertsChange,
  onForecast,
}) => {
  const { can } = useTier();
  const [forecast, setForecast] = useState<ExtendedWeatherForecast[]>([]);
  const [alerts, setAlerts] = useState<WeatherAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedGardenId, setSelectedGardenId] = useState<string | null>(null);
  const [lunarAdvice, setLunarAdvice] = useState<LunarAdvice | null>(null);
  const [locationName, setLocationName] = useState<string | null>(null);

  // Filtra solo i giardini con coordinate valide (supporta sia latitude/longitude che lat/lon legacy)
  const gardensWithCoordinates = gardens
    .map((garden) => ({
      garden,
      coordinates: normalizeGeoCoordinates(garden.coordinates),
    }))
    .filter(
      (
        entry
      ): entry is { garden: Garden; coordinates: { latitude: number; longitude: number } } =>
        !!entry.coordinates
    );
  
  // Trova il giardino attualmente selezionato per il meteo
  // Se non c'è selezione manuale, usa le coordinate passate come props
  const selectedGardenEntry = selectedGardenId 
    ? gardensWithCoordinates.find((entry) => entry.garden.id === selectedGardenId)
    : null;
  const selectedGarden = selectedGardenEntry?.garden;

  // Coordinate da usare per il meteo - priorità alle props se non c'è selezione manuale
  const weatherLat = selectedGardenEntry?.coordinates.latitude ?? latitude;
  const weatherLng = selectedGardenEntry?.coordinates.longitude ?? longitude;

  // DEBUG: Log dettagliato delle coordinate meteo
  useEffect(() => {
    console.log('🌤️ METEO DEBUG:', {
      propsLatitude: latitude,
      propsLongitude: longitude,
      selectedGardenId,
      selectedGardenName: selectedGarden?.name || 'NESSUNO',
      selectedGardenCoords: selectedGardenEntry?.coordinates || 'N/A',
      finalWeatherLat: weatherLat,
      finalWeatherLng: weatherLng,
      gardensCount: gardens.length,
      gardensWithCoordsCount: gardensWithCoordinates.length,
      allGardens: gardens.map(g => ({
        id: g.id,
        name: g.name,
        lat: normalizeGeoCoordinates(g.coordinates)?.latitude,
        lng: normalizeGeoCoordinates(g.coordinates)?.longitude
      }))
    });
  }, [latitude, longitude, selectedGardenId, weatherLat, weatherLng, gardens, gardensWithCoordinates.length, selectedGardenEntry?.coordinates, selectedGarden?.name]);

  // Calcola consigli lunari
  const calculateLunarAdvice = (): LunarAdvice => {
    const moonPhase = calculateMoonPhase(new Date());
    
    switch (moonPhase.phase) {
      case 'WaxingCrescent':
      case 'FirstQuarter':
      case 'WaxingGibbous':
        return {
          phase: 'Luna Crescente',
          phaseIcon: '🌒',
          description: 'Linfa verso l\'alto - Energia ascendente',
          goodFor: [
            'Semina ortaggi da frutto (pomodori, peperoni, zucchine)',
            'Semina legumi (fagioli, piselli, fave)',
            'Semina verdure a foglia per sviluppo vegetativo',
            'Raccolta di frutti e semi'
          ],
          avoidFor: [
            'Semina ortaggi da radice',
            'Trapianti delicati',
            'Potature importanti'
          ],
          todayAdvice: 'Ottimo momento per seminare pomodori, zucchine e fagioli!'
        };
        
      case 'WaningGibbous':
      case 'LastQuarter':
      case 'WaningCrescent':
        return {
          phase: 'Luna Calante',
          phaseIcon: '🌘',
          description: 'Linfa verso le radici - Energia discendente',
          goodFor: [
            'Semina ortaggi da radice (carote, cipolle, patate)',
            'Trapianti (favorisce radicamento)',
            'Semina verdure a cespo (lattughe, cavoli)',
            'Raccolta per conservazione (aglio, cipolle)'
          ],
          avoidFor: [
            'Semina ortaggi da frutto',
            'Raccolta di frutti freschi'
          ],
          todayAdvice: 'Perfetto per trapiantare e seminare carote, cipolle e lattughe!'
        };
        
      case 'Full':
        return {
          phase: 'Luna Piena',
          phaseIcon: '🌕',
          description: 'Massima vitalità - Energia al picco',
          goodFor: [
            'Raccolta di erbe aromatiche',
            'Raccolta per uso immediato',
            'Osservazione delle piante'
          ],
          avoidFor: [
            'Semine delicate',
            'Trapianti stressanti'
          ],
          todayAdvice: 'Momento ideale per raccogliere erbe aromatiche al massimo della potenza!'
        };
        
      case 'New':
      default:
        return {
          phase: 'Luna Nuova',
          phaseIcon: '🌑',
          description: 'Fase di riposo - Energia minima',
          goodFor: [
            'Preparazione del terreno',
            'Pulizia dell\'orto',
            'Pianificazione semine future'
          ],
          avoidFor: [
            'Semine importanti',
            'Trapianti'
          ],
          todayAdvice: 'Momento perfetto per preparare il terreno e pianificare!'
        };
    }
  };

  // Reverse geocoding per ottenere il nome della località
  useEffect(() => {
    if (weatherLat && weatherLng) {
      getLocationInfo(weatherLat, weatherLng).then(info => {
        if (info) {
          setLocationName(formatLocationForDisplay(info));
        }
      }).catch(err => {
        console.warn('Geocoding fallito:', err);
      });
    }
  }, [weatherLat, weatherLng]);

  const request = React.useRef(0);
  const loadForecast = useCallback(async () => {
    const id = ++request.current;
    onForecast?.(null);
    try {
      setLoading(true);
      setError(null);
      setAlerts([]);
      onAlertsChange?.([]);

      const timeoutId = setTimeout(() => {
        if (id !== request.current) return;
        setLoading(false);
        setError('Timeout: impossibile caricare le previsioni meteo');
      }, 10000);

      try {
        // SKIP CACHE - Fetch direttamente dall'API per dati freschi
        console.log('🌤️ Fetching FRESH weather data (skipping cache)...');
        
        // Fetch from API
        const data = await getWeatherForecast7Days(weatherLat, weatherLng);
        clearTimeout(timeoutId);
        if (id !== request.current) return;

        if (data && data.length > 0) {
          // Transform the data to match expected interface
          const transformedData = data.map(item => ({
            date: item.date,
            temp: item.temp_max ?? item.temp_min ?? Number.NaN,
            code: item.weathercode ?? Number.NaN,
            rainForecastMm: item.precipitation || 0,
            windSpeed: item.wind_speed || 0,
            humidity: item.humidity || 60,
            condition: item.condition || 'Variabile'
          }));
          
          console.log('🌤️ Fresh weather data:', transformedData[0]);
          
          setForecast(transformedData);
          const today = transformedData[0];
          if (Number.isFinite(today.code)) onForecast?.({ latitude: weatherLat, longitude: weatherLng, code: today.code, date: today.date });
          // Aggiorna la cache con i nuovi dati
          await cacheForecast(weatherLat, weatherLng, normalizeForecastList(transformedData));
          if (id !== request.current) return;
          const generatedAlerts = generateWeatherAlerts(data, activePlants);
          setAlerts(generatedAlerts);
          onAlertsChange?.(generatedAlerts);
        } else {
          setError('Nessun dato meteo disponibile');
          onAlertsChange?.([]);
        }
      } catch (innerErr) {
        clearTimeout(timeoutId);
        throw innerErr;
      }
    } catch (err) {
      if (id !== request.current) return;
      console.error('Error loading weather forecast:', err);

      // Fallback: se l'API live fallisce (es. rate limit 429), prova la
      // cache scritta dall'ultimo fetch riuscito invece di mostrare subito
      // un errore all'utente.
      try {
        const cached = await getCachedForecast(weatherLat, weatherLng);
        if (id !== request.current) return;
        if (cached && cached.length > 0) {
          console.warn('🌤️ Weather API failed, using cached forecast instead');
          setForecast(cached);
          setError(null);
        } else {
          setError('Errore nel caricamento delle previsioni meteo');
          onAlertsChange?.([]);
        }
      } catch (cacheErr) {
        console.error('Error reading weather cache fallback:', cacheErr);
        setError('Errore nel caricamento delle previsioni meteo');
        onAlertsChange?.([]);
      }
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [weatherLat, weatherLng, activePlants, onAlertsChange, onForecast]);

  useEffect(() => {
    const hasAccess = can('advancedWeather');

    // Calcola sempre i consigli lunari
    setLunarAdvice(calculateLunarAdvice());

    if (!hasAccess) {
      setLoading(false);
      return;
    }

    // Carica previsioni meteo solo se le coordinate sono cambiate
    loadForecast();
    return () => { request.current++; onForecast?.(null); };
  }, [weatherLat, weatherLng, can, loadForecast, onForecast]);

  const getWeatherCondition = (code: number) => {
    // Weather codes from Open-Meteo API
    if (code === 0) return 'Sereno';
    if (code >= 1 && code <= 3) return 'Parzialmente nuvoloso';
    if (code >= 45 && code <= 48) return 'Nebbia';
    if (code >= 51 && code <= 55) return 'Pioggia leggera';
    if (code >= 56 && code <= 57) return 'Pioggia gelata';
    if (code >= 61 && code <= 65) return 'Pioggia';
    if (code >= 66 && code <= 67) return 'Pioggia gelata';
    if (code >= 71 && code <= 75) return 'Neve';
    if (code >= 77 && code <= 77) return 'Granelli di neve';
    if (code >= 80 && code <= 82) return 'Rovesci';
    if (code >= 85 && code <= 86) return 'Rovesci di neve';
    if (code >= 95 && code <= 99) return 'Temporale';
    return 'Variabile';
  };

  const getWeatherIcon = (code: number, temp: number) => {
    if (!Number.isFinite(code)) return <Cloud className="text-gray-500" size={24} />;
    // Weather codes from Open-Meteo API
    // 0 = Clear sky, 1-3 = Partly cloudy, 45-48 = Fog, 51-67 = Rain, 71-77 = Snow, 80-99 = Showers/Thunderstorms
    if (code >= 51 && code <= 67) {
      return <CloudRain className="text-blue-500" size={24} />;
    }
    if ((code >= 80 && code <= 82) || (code >= 95 && code <= 99)) {
      return <CloudRain className="text-blue-600" size={24} />;
    }
    if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
      return <Snowflake className="text-blue-300" size={24} />;
    }
    if (code >= 1 && code <= 48) {
      return <Cloud className="text-gray-500" size={24} />;
    }
    if (temp > 25) {
      return <ThermometerSun className="text-orange-500" size={24} />;
    }
    return <Sun className="text-yellow-full max-w-sm" size={24} />;
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    if (date.toDateString() === today.toDateString()) {
      return 'Oggi';
    }
    if (date.toDateString() === tomorrow.toDateString()) {
      return 'Domani';
    }
    return date.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' });
  };

  // Combina consigli meteo e lunari
  const getCombinedAdvice = () => {
    if (!lunarAdvice) return [];
    
    const advice = [lunarAdvice.todayAdvice];
    
    alerts.forEach((alert) => advice.push(`⚠️ ${alert.action}`));
    
    return advice;
  };

  if (!can('advancedWeather')) {
    return (
      <div className="bg-gradient-to-br from-blue-50 to-purple-50 rounded-2xl shadow-lg border border-blue-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="p-1 bg-blue-100 rounded-lg">
              <LivingWeather
                scene="moon"
                moonPhase={moonFractionFromDays(calculateMoonPhase(new Date()).daysInCycle)}
                label="Fase lunare attuale"
                className="h-12 w-12"
                fallback={<Moon className="text-blue-600" size={24} />}
              />
            </div>
            <div>
              <h3 className="font-bold text-gray-900">Consigli Lunari</h3>
              <p className="text-sm text-gray-600">Tradizione contadina</p>
            </div>
          </div>
          <span className="text-xl md:text-2xl">{lunarAdvice?.phaseIcon}</span>
        </div>

        {lunarAdvice && (
          <div className="space-y-4">
            <div className="bg-white/70 rounded-lg p-4">
              <div className="flex items-center gap-3 mb-2">
                <span className="text-lg">{lunarAdvice.phaseIcon}</span>
                <span className="font-semibold text-gray-900">{lunarAdvice.phase}</span>
              </div>
              <p className="text-sm text-gray-600 mb-3">{lunarAdvice.description}</p>
              
              <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                <div className="flex items-center gap-3 mb-2">
                  <Lightbulb className="text-green-600" size={16} />
                  <span className="font-semibold text-green-800">Consiglio di oggi</span>
                </div>
                <p className="text-sm text-green-700">{lunarAdvice.todayAdvice}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const scene = weatherSceneFromCode(forecast[0]?.code, new Date().getHours() >= 6 && new Date().getHours() < 20);
  if (compact) {
    const today=forecast[0]
    return <div className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Meteo in campo</h2>
        <span className="text-sm text-[#58695f]">{locationName}</span>
      </div>
      {loading ? <p role="status">Caricamento meteo…</p> : error || !today ? <p role="status">{error || 'Previsioni non disponibili.'}</p> : <>
        <div className="my-4 flex items-center gap-3">
          <LivingWeather scene={scene} moonPhase={moonFractionFromDays(calculateMoonPhase(new Date()).daysInCycle)}
            label="Previsione meteo di oggi" className="h-14 w-14" fallback={getWeatherIcon(today.code,today.temp)}/>
          <strong className="text-3xl tabular-nums">{Number.isFinite(today.temp)?Math.round(today.temp)+'°':'—'}</strong>
          <div className="text-sm">{getWeatherCondition(today.code)}<p className="text-[#58695f]">{today.rainForecastMm} mm · {today.windSpeed} km/h</p></div>
        </div>
        <div className="grid grid-cols-3 gap-1 border-t border-[#e6ebe4] pt-3">
          {forecast.slice(1,4).map(day=><div key={day.date} className="flex flex-col items-center gap-1 text-sm">
            <span>{formatDate(day.date)}</span>{getWeatherIcon(day.code,day.temp)}<strong>{Number.isFinite(day.temp)?Math.round(day.temp)+'°':'—'}</strong><span className="text-xs">{day.rainForecastMm} mm</span>
          </div>)}
        </div>
        <details className="mt-4 text-sm"><summary className="cursor-pointer py-2 font-semibold text-emerald-800">Settimana e fase lunare</summary>
          {forecast.slice(4).map(day=><p key={day.date} className="py-1">{formatDate(day.date)} · {getWeatherCondition(day.code)} · {Number.isFinite(day.temp)?Math.round(day.temp)+'°':'—'} · {day.rainForecastMm} mm</p>)}
          {lunarAdvice && <p className="mt-3"><strong>{lunarAdvice.phase}</strong> · {lunarAdvice.todayAdvice}</p>}
        </details>
      </>}
    </div>
  }
  return (
    <div className="bg-gradient-to-br from-blue-50 to-purple-50 rounded-2xl shadow-lg border border-blue-200 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-1 bg-blue-100 rounded-lg">
            {!loading && !error && Number.isFinite(forecast[0]?.code) ? <LivingWeather
              scene={scene}
              moonPhase={moonFractionFromDays(calculateMoonPhase(new Date()).daysInCycle)}
              label="Previsione meteo di oggi"
              className="h-14 w-14"
              fallback={scene === 'moon' ? <Moon className="text-blue-600" size={24} /> : getWeatherIcon(forecast[0].code, forecast[0].temp)}
            /> : <div className="flex h-14 w-14 items-center justify-center">
              <Cloud className="text-blue-600" size={24} aria-label="Previsione non disponibile" />
            </div>}
          </div>
          <div>
            <h3 className="font-bold text-gray-900">Meteo & Luna</h3>
            <p className="text-sm text-gray-600">Previsioni e consigli</p>
            {locationName && (
              <div className="flex items-center gap-1 text-xs text-blue-600 mt-0.5">
                <MapPin size={11} />
                <span>{locationName}</span>
              </div>
            )}
          </div>
        </div>
        
        {/* Garden Selector */}
        {gardensWithCoordinates.length > 1 && (
          <div className="flex items-center gap-3">
            <MapPin size={16} className="text-gray-500" />
            <select
              value={selectedGarden?.id || ''}
              onChange={(e) => setSelectedGardenId(e.target.value)}
              className="text-sm border border-gray-300 rounded-lg px-2 py-1 bg-white"
            >
              {gardensWithCoordinates.map((entry) => (
                <option key={entry.garden.id} value={entry.garden.id}>
                  {entry.garden.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading && (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="animate-spin text-blue-600" size={32} />
          <span className="ml-2 text-gray-600">Caricamento...</span>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="text-red-600" size={20} />
            <span className="text-red-800 font-medium">Errore Meteo</span>
          </div>
          <p className="text-red-700 text-sm mt-1">{error}</p>
        </div>
      )}

      {!loading && !error && (
        <div className="space-y-6">
          {/* Today's Weather + Lunar */}
          <div className="grid grid-cols-1 md:grid-cols-1 md:grid-cols-2 gap-4">
            {/* Weather Today */}
            {forecast.length > 0 && (
              <div className="bg-white/70 rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-semibold text-gray-900">Oggi</span>
                  {getWeatherIcon(forecast[0].code, forecast[0].temp)}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xl md:text-2xl font-bold text-gray-900">
                      {Math.round(forecast[0].temp)}°C
                    </span>
                    <div className="text-right text-sm text-gray-600">
                      <div className="flex items-center gap-3">
                        <Droplets size={14} />
                        {forecast[0].rainForecastMm}mm
                      </div>
                      <div className="flex items-center gap-3">
                        <Wind size={14} />
                        {forecast[0].windSpeed} km/h
                      </div>
                    </div>
                  </div>
                  <p className="text-sm text-gray-600">{getWeatherCondition(forecast[0].code)}</p>
                </div>
              </div>
            )}

            {/* Lunar Phase */}
            {lunarAdvice && (
              <div className="bg-white/70 rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-semibold text-gray-900">Fase Lunare</span>
                  <span className="text-xl md:text-2xl">{lunarAdvice.phaseIcon}</span>
                </div>
                <div className="space-y-2">
                  <p className="font-medium text-gray-900">{lunarAdvice.phase}</p>
                  <p className="text-sm text-gray-600">{lunarAdvice.description}</p>
                </div>
              </div>
            )}
          </div>

          {/* Combined Advice */}
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex items-center gap-3 mb-3">
              <Lightbulb className="text-green-600" size={20} />
              <span className="font-semibold text-green-800">Consigli di Oggi</span>
            </div>
            <div className="space-y-2">
              {getCombinedAdvice().map((advice, index) => (
                <p key={index} className="text-sm text-green-700 flex items-start gap-3">
                  <span className="text-green-600 mt-0.5">•</span>
                  <span>{advice}</span>
                </p>
              ))}
            </div>
          </div>

          {/* 7-Day Forecast */}
          {forecast.length > 1 && (
            <div className="bg-white/70 rounded-lg p-4">
              <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-3">
                <Calendar size={18} />
                Prossimi Giorni
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                {forecast.slice(1, 8).map((day, index) => (
                  <div key={index} className="text-center">
                    <p className="text-xs text-gray-600 mb-1">
                      {day.date ? formatDate(day.date) : 'N/A'}
                    </p>
                    <div className="flex justify-center mb-1">
                      {getWeatherIcon(day.code, day.temp)}
                    </div>
                    <p className="text-sm font-medium text-gray-900">
                      {Math.round(day.temp)}°
                    </p>
                    <p className="text-xs text-blue-600">
                      {day.rainForecastMm}mm
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Weather Alerts */}
          {alerts.length > 0 && (
            <div className="space-y-2">
              {alerts.map((alert, index) => (
                <div key={index} className={`border rounded-lg p-3 ${
                  alert.severity === 'HIGH' ? 'bg-red-50 border-red-200' :
                  alert.severity === 'MEDIUM' ? 'bg-yellow-50 border-yellow-200' :
                  'bg-blue-50 border-blue-200'
                }`}>
                  <div className="flex items-center gap-3">
                    <AlertTriangle className={
                      alert.severity === 'HIGH' ? 'text-red-600' :
                      alert.severity === 'MEDIUM' ? 'text-yellow-600' :
                      'text-blue-600'
                    } size={18} />
                    <span className={`font-medium ${
                      alert.severity === 'HIGH' ? 'text-red-800' :
                      alert.severity === 'MEDIUM' ? 'text-yellow-800' :
                      'text-blue-800'
                    }`}>
                      {alert.message}
                    </span>
                  </div>
                  <p className={`text-sm mt-1 ${
                    alert.severity === 'HIGH' ? 'text-red-700' :
                    alert.severity === 'MEDIUM' ? 'text-yellow-700' :
                    'text-blue-700'
                  }`}>
                    <strong>Cosa fare ora:</strong> {alert.action}
                  </p>
                  <ol className={`mt-2 space-y-1 pl-5 list-decimal text-sm ${
                    alert.severity === 'HIGH' ? 'text-red-700' :
                    alert.severity === 'MEDIUM' ? 'text-yellow-700' :
                    'text-blue-700'
                  }`}>
                    {alert.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  {alert.evidence.length > 0 && (
                    <p className="mt-2 text-xs text-gray-600">
                      <strong>Perché:</strong> {alert.evidence.join(' · ')}
                    </p>
                  )}
                  {alert.safetyNotice && (
                    <p className="mt-2 text-xs font-medium text-red-800">
                      {alert.safetyNotice}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default WeatherLunarWidget;
