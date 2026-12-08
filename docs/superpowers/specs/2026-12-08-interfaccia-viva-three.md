# Spec — Interfaccia viva (three.js) nell'app

Data: 2026-12-08 · Ambito: **solo l'app** (`/app/*`), non landing né login · Stato: direzione approvata, implementazione in revisione nella PR #174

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

## Decisioni iniziali
1. Stile: il look low-poly morbido piace, o vuoi un'altra direzione (più illustrato, più realistico)?
2. Marchio vivo in sidebar: sì o lasciamo `logo.png`?
3. Diorama sempre visibile o richiudibile dall'utente (preferenza salvata)?

---

# Fase A2 — Rifacimento dell'arte (l'idea resta, cambia la realizzazione)

Feedback utente: lo stile low-poly va bene, il disegno degli oggetti no. Questa sezione dice cosa va fatto. La direzione grafica è stata approvata l’8 dicembre 2026.

## Difetti osservati nel prototipo (screenshot `/test/living`)
1. **Pianta:** a 56 px è un bastoncino verde. Foglie = ellissoidi minuscoli, nessuna sagoma di foglia di pomodoro (dentata, lobata). Fiori e pomodori quasi invisibili. Terra = disco piatto senza vaso né ombra.
2. **Goccia:** forma corretta ma piatta; manca riflesso, spessore, ombra di contatto.
3. **Meteo:** nuvole di sfere grigie senza lobi leggibili; pioggia a trattini sottili che scompare in piccolo; luna senza crateri.
4. **Luce:** una sola luce direzionale + ambiente, tutto uniforme. Nessuna ombra di contatto, nessun contorno: oggetti "appiccicati" sullo sfondo.
5. **Leggibilità a 40–64 px:** le scene sono disegnate come se fossero grandi; i dettagli sotto i 2 px non servono.

## Cosa va fatto (requisiti di disegno)
**Regola generale:** disegnare per la dimensione reale d'uso (40–64 px e 160 px). Forme grandi e leggibili, pochi dettagli ma giusti, silhouette riconoscibile in monocromia.

**Luce e resa comuni (`LivingCanvas`)**
- Luce a tre punti: chiave calda, riempimento freddo, luce di bordo; luce emisferica cielo/terra.
- Ombra di contatto morbida sotto ogni oggetto (disco sfumato o `ContactShadows`).
- Materiali con gradiente per vertice (verde più chiaro in punta, più scuro alla base), niente colore piatto uniforme.
- Contorno leggero (inverted hull) opzionale per staccare dallo sfondo chiaro.
- Tone mapping e spazio colore dichiarati una volta sola e condivisi da tutte le scene.

**Pianta di pomodoro**
- Vaso o aiuola arrotondata con bordo e terra con volume; ombra di contatto.
- Fusto curvo (curva + tubo) con nodi e leggera pelurie scura; tutore dritto.
- Foglia composta vera: foglioline con sagoma ovale-lobata e bordo dentellato (`Shape` estrusa, leggermente incurvata), nervatura centrale più chiara, picciolo che si piega sotto il peso.
- Fiori gialli a 5 petali stellati, ingranditi di ~1,5× rispetto a oggi.
- Pomodori: sfera schiacciata con costolature leggere, calice a stella 5 punte, riflesso speculare morbido; grappolo su gambo ramificato.
- Crescita leggibile in 4 stadi (germoglio, vegetativa, fioritura, frutti rossi) con transizioni lente, non scale uniformi.

**Goccia**
- Profilo a goccia con gradiente azzurro→blu, highlight speculare in alto a sinistra, trasparenza leggera, ombra sull'asse del suolo, increspature concentriche.

**Meteo**
- Sole: disco con corona sfumata e 8–12 raggi arrotondati che respirano.
- Nuvola: 4–5 lobi di dimensioni diverse con base piatta e ombra interna più fredda.
- Pioggia: gocce più grosse e meno numerose, cadenza irregolare. Neve: fiocchi grandi e lenti.
- Luna: crateri in rilievo, terminatore morbido che segue la fase reale.

## Processo (per non perdersi)
1. Per ogni oggetto: bozza della sagoma (screenshot a 56 e 160 px) prima di rifinire.
2. Un oggetto alla volta, con confronto prima/dopo su sfondo chiaro e scuro.
3. Revisione di un verificatore indipendente: elenco di cosa ancora non convince. Niente "fatto" con difetti visibili.
4. Approvazione dell'utente sul risultato prima delle fasi B–E.

## Skill e strumenti da usare
- `frontend-design`, `impeccable`, `taste-design`, `emil-design-eng`, `apple-design`: direzione visiva, rifinitura, movimento fisico/morbido, restrizione.
- `better-colors`, `better-ui`: palette e contrasto su sfondo chiaro e scuro.
- `img2threejs`: solo come metodo di verifica (confronto a schede affiancate, orbita su 2+ angoli). Non si usa la pipeline completa: non esistono immagini di riferimento, i modelli sono procedurali.
- Coordinamento: team ruflo `Orto Mio Pro — Interfaccia viva`, run `run_10df91c8`, con task A2 pianta, A2 meteo/goccia, A2 verifica, fasi B–E.

## Esito delle fasi B–E · 8 dicembre 2026

Il panorama si può chiudere. Il browser memorizza la preferenza. La pagina Salute e il riepilogo usano lo stesso indice stimato. Gli anelli dei sensori e la foglia del marchio sono SVG per evitare un canvas per dispositivo e il caricamento di Three.js su tutte le pagine. Il marchio originale resta il ripiego. La lista irrigua riserva al massimo sei scene e il contatore di sviluppo avvisa se la pagina supera la soglia.

Nelle prove su dati di esempio il panorama ha raggiunto circa 60 fps su Chrome desktop e nei due formati mobili emulati. Fuori schermo si sono misurati zero disegni e 1,99% di CPU del browser. Il costo dei file dinamici sulla dashboard è 277.781 byte gzip e supera l’obiettivo di 160 KB. Nessuno di questi file compare nei manifest iniziali di home pubblica e login.

La [relazione di verifica](../reports/interfaccia-viva-be/README.md) contiene schermate, metodo, risultati e limiti. Restano la verifica grafica indipendente, Firefox e i telefoni fisici. Per la prova finale l’utente ha scelto i dati di esempio.
