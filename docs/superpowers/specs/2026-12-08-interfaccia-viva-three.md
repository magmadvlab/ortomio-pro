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

---

# Estensione — Fasi B–E (dettaglio)

## B. Diorama dell'orto (testata dashboard)
**Dove:** `components/shared/HomeDashboard.tsx`, sopra la riga `GardenCard` + `WeatherLunarWidget` (circa riga 539), solo se esiste `activeGarden`. Altezza 144 px mobile, 176 px da `lg`. Ripiego: il gradiente già presente (`from-blue-50 via-white to-green-50`) con altezza invariata, nessun salto di layout.

**Scena `LivingFieldScene` (`components/living/LivingFieldScene.tsx`):**
- terreno a bande (3 filari con solchi), 5–7 piantine procedurali riusando le geometrie di `LivingGrowth`, 1 sole/luna, 0–3 nuvole, pioggia/neve come in `LivingWeather`.
- Cielo e luce guidati da dati reali, non da un loop.

**Input (props, tutti opzionali con default sicuro):**
| Prop | Origine | Default |
|---|---|---|
| `hour` | `new Date().getHours()` al mount, aggiornato ogni 10 min | 12 |
| `season` | mese + emisfero (lat ≥ 0 nord) | `estate` |
| `weather` | `weatherSceneFromCode(forecast[0].code)` (già in `math.ts`) | `sun` |
| `plantCount` | colture attive del giardino, clamp 3–7 | 5 |
| `avgProgress` | media avanzamento colture, 0–1 | 0.5 |

**Logica pura nuova in `math.ts`:**
- `skyForHour(hour, season)` → `{ top, horizon, sunY, sunX, light, isNight }`; alba 6–8, giorno, tramonto 18–20, notte; in inverno alba più tarda e tramonto più presto.
- `seasonForDate(date, latitude)` → `primavera|estate|autunno|inverno`.
- `seasonTint(season)` → colore del terreno/foglie.
- Tutte pure, testate, nessun `Date.now()` dentro (data passata dal chiamante).

**Interazione:** nessuna oltre al leggero parallasse con il puntatore (disattivato su touch e con reduced-motion). La scena non è cliccabile e ha `aria-hidden`; sotto c'è sempre il testo reale (nome giardino, meteo) nelle card esistenti.

## C. Salute e segnali
**C1 `LivingHealthOrb`** (`components/living/LivingHealthOrb.tsx`), usata in `components/health/HealthDashboard.tsx` accanto al riepilogo `healthyCount / activePlants`.
- Input: `score` 0–100 calcolato da `healthyCount / activePlants.length`, con gravità degli alert (critici pesano 3, alti 2).
- Pura: `healthScore(active, critical, high, medium)` e `healthTone(score)` → `ok|attenzione|critico` (soglie ≥80, ≥50, <50).
- Resa: sfera morbida; verde `#1b7a6b` respiro lento, ambra pulsazione media, rosso `#c0392b` pulsazione più rapida ma sempre ≤ 1,2 Hz (nessun lampeggio). Il testo del punteggio resta in HTML accanto.

**C2 `LivingSignal`** (`components/living/LivingSignal.tsx`), per le card di dispositivi/sensori.
- Stato `DataTrust = 'measured' | 'estimated' | 'simulated' | 'absent'` (stesso vocabolario già usato nei servizi; non si inventa un nuovo termine).
- `measured`: anello che pulsa; `estimated`: anello tratteggiato lento; `simulated`: anello grigio fermo con etichetta «simulato»; `absent`: nessun anello, icona piatta.
- Regola di prodotto: **mai** mostrare uno stato più vivo di quanto il dato meriti. Un dato simulato non pulsa come uno misurato. Test pura `signalStyle(trust)`.

## D. Shell
- **D1** `components/professional/Sidebar.tsx` (riga ~51): sostituire `<Image src="/logo.png">` con `LivingMark` (foglia che oscilla, 40×40) mantenendo il `logo.png` come ripiego. Voci di menu restano lucide. Stesso trattamento opzionale in `components/consumer/Sidebar.tsx` e `components/shared/FreeSidebar.tsx` solo se il costo canvas resta ≤ 1 per pagina.
- **D2** Contatore canvas per pagina (`livingCanvasCount` in dev, log con `console.warn` oltre 6). Se una pagina supera 6, introdurre un canvas condiviso con `View` di drei; fino ad allora non si aggiunge dipendenza.

## E. Qualità e misura
- Pagine in cui contare i canvas: dashboard (marchio + diorama + meteo + traguardo = 4), irrigazione (marchio + N zone), salute (marchio + orb).
- Budget: 60 fps su desktop medio, ≥ 30 fps su telefono di fascia media, ≤ 5% CPU a scena ferma, +≤ 160 KB gzip solo sulle pagine con scene (three lazy).
- Matrice di verifica: desktop Chrome/Firefox, Safari iOS, Android Chrome; reduced-motion on/off; WebGL disabilitato; tab in background; rotazione schermo.

## Decisioni aperte (servono a te)
1. Stile: il look low-poly morbido piace, o vuoi un'altra direzione (più illustrato, più realistico)?
2. Marchio vivo in sidebar: sì o lasciamo `logo.png`?
3. Diorama sempre visibile o richiudibile dall'utente (preferenza salvata)?
