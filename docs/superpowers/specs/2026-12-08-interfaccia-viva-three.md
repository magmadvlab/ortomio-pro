# Spec — Interfaccia viva (three.js) nell'app

Data: 2026-12-08 · Ambito: **solo l'app** (`/app/*`), non landing né login · Stato: bozza, prototipo fatto

## Problema
L'app interna è un cruscotto statico: sfondo grigio, card bianche, icone piatte `lucide-react` (366 file). Dati vivi (meteo, fase lunare, irrigazione, avanzamento colture) sono mostrati come glifi identici a quelli di qualsiasi gestionale.

## Principi
1. **3D solo dove porta significato.** Ogni scena è guidata da un dato reale (codice meteo, fase lunare calcolata, giorni dall'ultima irrigazione, % avanzamento). Niente decorazione scollegata dai dati.
2. **Tre livelli:** *momenti vivi* (3D), *ambiente* (motion/CSS), *utilità* (lucide piatte, invariate: navigazione, azioni, tabelle).
3. **Mai dipendere dal 3D.** Ripiego sull'icona piatta se: `prefers-reduced-motion`, nessun WebGL, `saveData`, dispositivo debole (≤2 core / ≤2 GB), perdita contesto, errore di scena, SSR/prima del mount.
4. **Costo controllato:** three.js caricato in `next/dynamic` solo nel browser; rendering fermo (`frameloop="never"`) quando fuori schermo; `dpr` max 2; `powerPreference: low-power`.

## Linguaggio visivo
Oggetti morbidi e semplici (low-poly arrotondato), palette del brand: verde petrolio `#1b7a6b`, terra `#a67c52`, ambra `#d9962b`/`#f2b134`, azzurro acqua `#2b8fd6`. Movimento lento e organico (oscillazione, ondulazione), mai scattoso.

## Fatto in questa consegna (prototipo)
| Punto dell'app | Componente | Dato che lo guida |
|---|---|---|
| Header Meteo & Luna (`WeatherLunarWidget`) | `LivingWeather` sole/nuvola/pioggia/neve/luna | codice WMO Open-Meteo + giorno/notte |
| Variante senza meteo avanzato (stesso widget) | luna 3D | fase lunare reale (`calculateMoonPhase`), illuminazione corretta |
| Traguardo (`ProgressCard`) | `LivingGrowth` pianta di pomodoro (tutore, foglie composte, fiori, grappoli verdi→rossi) | % avanzamento |
| Zone irrigue (`IrrigationZoneList`) | `LivingDrop` goccia con increspature | giorni dall'ultima irrigazione |
Pagina di prova solo dev: `/test/living` (404 in produzione, esclusa da robots).

## Non-obiettivi
- Sostituire tutte le icone (navigazione, tabelle, pulsanti restano piatti: leggibilità).
- Modelli 3D scaricati o texture pesanti (solo geometrie procedurali).
- Landing e login (esplicitamente esclusi).

## Prossimi punti candidati (non ancora fatti)
1. **Diorama dell'orto** nella testata di `HomeDashboard`: scena a bassa poligonalità con stagione, ora del giorno e meteo reali.
2. **Salute coltura:** orb/foglia il cui colore e respiro dipendono dal punteggio di salute.
3. **Sidebar:** marchio vivo (foglia-circuito) e stato attivo con micro-movimento; voci restano lucide.
4. **Stato dispositivi/sensori:** pulsazione 3D per segnali vivi vs assenti (rispetta la distinzione misurato/stimato/simulato).
5. Rinnovo tipografico e superfici (sfondo, profondità) — da decidere dopo aver visto i momenti vivi in contesto.

## Criteri di accettazione
- Con reduced motion / senza WebGL ogni punto mostra l'icona piatta originale.
- Nessuna richiesta a three.js nelle pagine senza componenti vivi.
- Scena ferma fuori schermo.
- `npx tsc --noEmit` pulito; `npm run test:living` verde.

## Rischi
- Limite contesti WebGL del browser (~16): usare pochi canvas per pagina; piano B = un solo canvas condiviso con viewport (drei `View`).
- Peso bundle: three ≈ gzip ~150 KB, solo lazy.
- Verifica visiva sull'app autenticata non fatta in questa sessione (serve login): validata su pagina di prova e componenti reali con dati fittizi.
