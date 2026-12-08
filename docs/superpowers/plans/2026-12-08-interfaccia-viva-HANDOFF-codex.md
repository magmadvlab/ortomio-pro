# Handoff Codex — Interfaccia viva (three.js) in Orto Mio Pro

Branch: `claude/ui-living-three` (PR #174, draft). Ambito: solo `/app/*`, mai landing e login.
Documenti da leggere prima: `docs/superpowers/specs/2026-12-08-interfaccia-viva-three.md` (spec, sezione «Fase A2» inclusa) e `docs/superpowers/plans/2026-12-08-interfaccia-viva-three.md` (piano a fasi).
Prima di scrivere codice Next.js leggi `node_modules/next/dist/docs/` (vedi `AGENTS.md`: questa versione di Next ha differenze).

## Stato
Fase A fatta: `components/living/` ha `LivingCanvas` (gating, visibilità, ripiego), `math.ts` (logica pura + 14 test), `LivingWeather`, `LivingGrowth`, `LivingDrop`, integrati in `WeatherLunarWidget`, `ProgressCard`, `IrrigationZoneList`. Pagina prova dev: `/test/living`.
Problema: l'arte procedurale (sfere/coni) è troppo povera. **Decisione dell'utente: usare modelli 3D veri (`.glb`).** Idea e architettura restano, cambia solo come sono disegnati gli oggetti.

## Regole fisse
- Mai dipendere dal 3D: ripiego sull'icona lucide se reduced-motion, no WebGL, saveData, device debole, perdita contesto, errore, SSR.
- three.js solo in `next/dynamic` (`ssr:false`); `frameloop="never"` fuori schermo; `dpr` [1,2]; `low-power`.
- Pochi canvas per pagina (limite contesti WebGL ~16; piano B: un canvas condiviso con drei `View` oltre 6).
- Lo stato visivo non è mai più vivo del dato (misurato / stimato / simulato / assente).
- Italiano nell'interfaccia. Nessun nome o dato personale nei commit.
- Ogni fase chiude con `npx tsc --noEmit` pulito, `npm run test:living` verde, revisione del diff, commit e push. Non lasciare fasi a metà. Il merge lo decide l'utente.

## Passo 1 — Procurare i modelli `.glb` (CC0)
Da scaricare a mano dall'utente (il sandbox non raggiunge questi siti) e mettere in `public/models/living/`:
| File | Cosa cercare (low-poly, CC0) | Dove |
|---|---|---|
| `tomato-plant.glb` | tomato plant / potted plant, con frutti | poly.pizza, Quaternius, Kenney |
| `water-drop.glb` | water drop / droplet | poly.pizza |
| `sun.glb`, `cloud.glb`, `rain-cloud.glb`, `snow-cloud.glb`, `moon.glb` | weather icons 3D | poly.pizza, Kenney |
Requisiti: ≤ 60 KB l'uno (comprimere con `npx gltf-transform optimize in.glb out.glb --compress draco --texture-compress webp`), una sola texture ≤ 512 px, origine al centro-base, scala ~1 unità, licenza CC0 o CC-BY. Annotare autore e licenza in `public/models/living/CREDITS.md`. Se la pianta ha frutti e foglie come mesh separate, nominare i nodi: `Stem`, `Leaf_*`, `Flower_*`, `Fruit_*`, `Pot`.
Se un modello manca, tenere la scena procedurale attuale come ripiego e segnarlo in `CREDITS.md`.

## Passo 2 — Caricamento modelli
- Dipendenza: `@react-three/drei` (`useGLTF`, `ContactShadows`, `Environment` leggero). Verificare compatibilità con React 19 / R3F 9.8.
- `components/living/useLivingModel.ts`: wrapper di `useGLTF` con `Suspense`, `useGLTF.preload` solo al mount della pagina, decoder Draco da percorso locale (`public/draco/`), nessuna richiesta a CDN esterne.
- Se il caricamento fallisce → `SceneBoundary` mostra l'icona piatta.

## Passo 3 — Fase A2 con i modelli
- `LivingCanvas`: luce a tre punti, luce emisferica, `ContactShadows`, tone mapping unico. Illuminazione identica per tutte le scene.
- `LivingGrowth`: carica `tomato-plant.glb`. Crescita guidata da `progress` 0–1 in 4 stadi: germoglio (solo `Stem`, scala bassa), vegetativa (foglie `Leaf_*` che appaiono in sequenza con scala+rotazione ease), fioritura (`Flower_*`), frutti (`Fruit_*` che passano verde→rosso con lerp del colore del materiale). Oscillazione lenta del vento. Nessuna crescita a scala uniforme dell'intero modello.
- `LivingDrop`: modello goccia + increspature (anelli) + materiale `MeshPhysicalMaterial` con trasmissione bassa; portata → velocità di caduta.
- `LivingWeather`: un modello per condizione, scelto da `weatherSceneFromCode`; pioggia/neve come particelle `instancedMesh` (grandi, poche, cadenza irregolare); luna con fase reale (`moonLightPosition`).
- Mantenere le firme pubbliche e `fallback`/`label`/`className`.
- Verifica visiva: screenshot a 56 px e 160 px, sfondo chiaro e scuro, su `/test/living`. Elencare i difetti residui prima di dichiarare finito.

## Passo 4 — Fasi B–E (dopo l'ok dell'utente sull'arte)
**B. Diorama dashboard** (`components/shared/HomeDashboard.tsx` sopra la riga GardenCard+Meteo, ~riga 539). Test prima: `skyForHour(hour, season)`, `seasonForDate(date, lat)`, `seasonTint(season)` in `components/living/math.ts` (pure, nessun `Date.now()` interno). Scena `LivingFieldScene`: terreno a filari, piantine (riuso `tomato-plant.glb` istanziata 3–7 volte), cielo/luce da ora e stagione reali, meteo da `forecast[0].code`. Altezza 144 px mobile / 176 px `lg`. Ripiego: gradiente statico di pari altezza (nessun salto di layout). Parallasse solo desktop, off con reduced-motion. `aria-hidden`.
**C. Salute e segnali.** `healthScore(active, critical, high, medium)`, `healthTone(score)` (≥80 ok, ≥50 attenzione, <50 critico), `signalStyle(trust)`: funzioni pure con test (incluso «simulated non pulsa»). `LivingHealthOrb` in `components/health/HealthDashboard.tsx`; `LivingSignal` nelle card sensori/dispositivi (`grep -rn "simulated" components`). Pulsazione ≤ 1,2 Hz, niente lampeggi. Testo del punteggio sempre in HTML.
**D. Sidebar.** `LivingMark` (foglia che oscilla) al posto di `<Image src="/logo.png">` in `components/professional/Sidebar.tsx` (~riga 51), con `logo.png` come ripiego. Voci menu restano lucide. Contatore canvas in dev (`console.warn` oltre 6).
**E. Qualità.** Misurare FPS, CPU a riposo (≤ 5%), memoria, peso gzip con/senza three (budget ≤ +160 KB solo sulle pagine con scene). Verificare: reduced-motion, WebGL off, tab in background, rotazione schermo, Safari iOS. Riportare i numeri nella PR; portare la PR da draft a pronta.

## Criteri di accettazione globali
- Con reduced-motion o senza WebGL ogni punto mostra l'icona piatta originale.
- Nessuna richiesta a three.js né ai `.glb` nelle pagine senza scene vive.
- Scena ferma fuori schermo.
- `npx tsc --noEmit` pulito; `npm run test:living` e `npm run test:app` verdi (c'è 1 fallimento preesistente in `smartDeviceAutomationAnalyticsService.test.ts`, presente anche su main: non è tuo).
- Non toccare le fasi 1–5 del Quaderno di Campagna (`docs/superpowers/plans/2026-12-08-quaderno-campagna-fasi-1-5.md`): sono su un altro filone.

## Cose da NON fare
Non rimuovere le icone lucide di navigazione, tabelle, pulsanti. Non usare CDN esterne per modelli o decoder. Non aggiungere three.js a pagine senza scene. Non mergiare la PR.
