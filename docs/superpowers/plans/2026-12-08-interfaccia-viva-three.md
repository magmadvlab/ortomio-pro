# Piano — Interfaccia viva (three.js)

Spec: `docs/superpowers/specs/2026-12-08-interfaccia-viva-three.md`
Regola di lavoro: ogni fase termina con `npx tsc --noEmit` pulito, `npm run test:living` verde, revisione del diff, commit e push. Nessuna fase resta a metà.

## Fase A — Fondamenta e primi tre punti (FATTA, PR #174)
- [x] A1 Dipendenze `three`, `@react-three/fiber`, `@types/three`
- [x] A2 `components/living/math.ts` + 14 test
- [x] A3 `LivingCanvas` (gating, visibilità, boundary, perdita contesto)
- [x] A4 `LivingWeather`, `LivingGrowth` (pomodoro), `LivingDrop`, import lazy
- [x] A5 Integrazione: `WeatherLunarWidget`, `ProgressCard`, `IrrigationZoneList`
- [x] A6 Pagina prova `/test/living` (solo dev)
- [x] A7 `test:living` dentro `test:app`

## Fase A2 — Rifacimento dell'arte (direzione approvata)
Requisiti nella sezione «Fase A2» della spec e nel [passaggio di consegne](./2026-12-08-interfaccia-viva-HANDOFF-codex.md). [Anteprime e verifiche](../reports/interfaccia-viva-a2/README.md).
- [x] A2.1 Luce e resa comuni in `LivingCanvas` (tre punti, emisferica, ombra di contatto, gradiente per vertice, tone mapping unico)
- [x] A2.2 Pianta di pomodoro: vaso, fusto curvo, foglia composta dentata con nervatura, fiori a 5 petali, pomodori con calice e riflesso, 4 stadi di crescita
- [x] A2.3 Goccia: gradiente, highlight, trasparenza, ombra, increspature
- [x] A2.4 Meteo: sole con corona, nuvola a lobi, pioggia/neve più grandi, luna con crateri
- [x] A2.5 Bozze sagoma a 56 e 160 px, su sfondo chiaro e scuro, per ogni oggetto
- [ ] A2.6 Verifica grafica indipendente. Sono disponibili il confronto prima/dopo, due angoli di ripresa e l’elenco dei limiti residui.
- [x] A2.7 `tsc` pulito, `test:living` verde, commit, push
- [x] A2.8 Direzione grafica approvata dall’utente l’8 dicembre 2026. Si procede con le fasi B–E.

## Fase B — Diorama dashboard
Dipende da: A2.8 (approvazione arte) e decisioni 2–3.
- [x] B1 Test prima: aggiungere a `__tests__/living/livingMath.test.ts` i casi di `skyForHour` (alba/giorno/tramonto/notte, inverno vs estate), `seasonForDate` (emisfero nord/sud, bordi 20–21 mar/giu/set/dic), `seasonTint`
- [x] B2 Implementare le tre funzioni pure in `components/living/math.ts` (rosso → verde)
- [x] B3 `components/living/LivingFieldScene.tsx`: terreno, filari, piantine (riuso geometrie di `LivingGrowth`, estrarle in `components/living/plantParts.ts`), cielo, sole/luna, meteo
- [x] B4 Export lazy in `components/living/index.tsx`
- [x] B5 Integrare in `components/shared/HomeDashboard.tsx` sopra la riga garden/meteo; props da `activeGarden`, `forecast`, colture attive; ripiego = gradiente statico di pari altezza
- [x] B6 Aggiungere il diorama a `/test/living` con selettori ora/stagione/meteo per prova manuale
- [x] B7 Screenshot headless: mattina/mezzogiorno/notte × sole/pioggia; controllo nessun salto di layout
- [x] B8 Revisione, `tsc`, test, commit, push
Criterio: cambiando ora/stagione/meteo la scena cambia coerentemente; con reduced-motion si vede il gradiente.

## Fase C — Salute e segnali
- [x] C1 Test: `healthScore`, `healthTone`, `signalStyle` (tutti gli stati, incluso «simulated non pulsa»)
- [x] C2 Funzioni pure in `math.ts`
- [x] C3 `LivingHealthOrb.tsx` + integrazione in `components/health/HealthDashboard.tsx` (accanto a `healthyCount`)
- [x] C4 `LivingSignal.tsx` + integrazione nelle card dispositivi/sensori (individuare i file con `grep -rn "simulated" components`)
- [x] C5 Aggiungere entrambi a `/test/living`
- [x] C6 Revisione, `tsc`, test, commit, push
Criterio: lo stato visivo non è mai «più vivo» del dato; testo del punteggio sempre presente in HTML.

## Fase D — Shell
- [x] D1 `LivingMark.tsx` (foglia che oscilla) e uso in `components/professional/Sidebar.tsx` con ripiego `logo.png`
- [x] D2 Contatore canvas per pagina in dev (`console.warn` oltre 6) in `LivingCanvas`
- [x] D3 Decisione su `View` condiviso solo se il contatore supera la soglia nelle pagine reali
- [x] D4 Revisione, `tsc`, test, commit, push

## Fase E — Qualità (chiusura)
- [x] E1 Verifica con dati di esempio concordata con l’utente, in formato desktop e mobile. Accesso autenticato e dati reali esclusi da questa prova.
- [x] E2 [Misure e schermate](../reports/interfaccia-viva-be/README.md) nella PR. Il peso dinamico della dashboard supera il budget di 160 KB gzip.
- [ ] E3 Verificati Chrome e WebKit, movimento ridotto, WebGL disabilitato, scheda nascosta simulata e rotazione emulata. Restano Firefox e i dispositivi fisici iOS e Android.
- [x] E4 Spec aggiornata e PR predisposta per la revisione. Il merge resta all’utente.

## Rischi e mitigazioni
| Rischio | Mitigazione |
|---|---|
| Troppi contesti WebGL | contatore D2, `View` condiviso se > 6 |
| Peso bundle | three solo in `next/dynamic`, mai importato da pagine senza scene |
| Batteria mobile | `frameloop` fermo fuori schermo, `low-power`, dpr ≤ 2, gating dispositivi deboli |
| Scena che dice più del dato | `signalStyle`, test dedicati, testo reale sempre accanto |
| Verifica visiva senza login | pagina `/test/living` + E1 con te |
