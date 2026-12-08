# Piano — Interfaccia viva (three.js)

Spec: `docs/superpowers/specs/2026-12-08-interfaccia-viva-three.md`

## Fase A — Fondamenta e primi tre punti (fatta)
- [x] A1 Dipendenze: `three`, `@react-three/fiber`, `@types/three`
- [x] A2 Logica pura testata (`components/living/math.ts`): `decideLiving`, `moonLightPosition`, `growthStage`, `weatherSceneFromCode`, `moonFractionFromDays`, `irrigationFlowFromDays` — `__tests__/living/livingMath.test.ts` (14 test)
- [x] A3 `LivingCanvas` (gating, visibilità, boundary, perdita contesto, ripiego)
- [x] A4 Scene: `LivingWeather`, `LivingGrowth`, `LivingDrop` + import lazy `components/living/index.tsx`
- [x] A5 Integrazione: `WeatherLunarWidget`, `ProgressCard`, `IrrigationZoneList`
- [x] A6 Pagina prova `/test/living` (solo dev)
- [x] A7 `npm run test:living` aggiunto a `test:app`; `tsc` pulito

## Fase B — Testata dashboard (da fare)
- [ ] B1 `LivingFieldScene`: terreno, filari, cielo con ora/stagione/meteo reali (props da `HomeDashboard`)
- [ ] B2 Test pura: `skyForHour(hour, season)` (colori/luce)
- [ ] B3 Integrazione in `components/shared/HomeDashboard.tsx` con ripiego statico (gradiente)

## Fase C — Salute e segnali (da fare)
- [ ] C1 `LivingHealthOrb` (punteggio → colore/respiro) in `components/health`
- [ ] C2 `LivingSignal` per stato sensori (misurato/stimato/assente/simulato)

## Fase D — Shell (da fare)
- [ ] D1 Marchio vivo nella `ProfessionalSidebar` (solo header, voci restano lucide)
- [ ] D2 Valutare canvas condiviso (`View`) se le pagine superano ~6 canvas

## Fase E — Qualità
- [ ] E1 Verifica sull'app autenticata con dati reali (richiede login) su desktop e mobile
- [ ] E2 Misura: FPS, memoria, peso bundle con/ senza three; budget: scena ≤ 5% CPU a riposo
- [ ] E3 Verifica reduced-motion e senza WebGL (screenshot del ripiego)
