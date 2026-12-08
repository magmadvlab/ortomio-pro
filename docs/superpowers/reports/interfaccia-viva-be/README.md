# Interfaccia viva · Prove delle fasi B–E

8 dicembre 2026 · [PR #174](https://github.com/magmadvlab/ortomio-pro/pull/174) · Codice verificato al commit `37cee392`.

La verifica usa dati di esempio su `/test/living` in sviluppo, come concordato. La pagina usa i componenti dell’app e non richiede un account. La prova non copre il flusso autenticato, i dati di produzione o un telefono fisico.

## Panorama

| Ora | Sereno | Pioggia |
| --- | --- | --- |
| 7 | ![Mattina serena](./panorama-7-sun.jpg) | ![Mattina di pioggia](./panorama-7-rain.jpg) |
| 12 | ![Mezzogiorno sereno](./panorama-12-sun.jpg) | ![Mezzogiorno di pioggia](./panorama-12-rain.jpg) |
| 23 | ![Notte serena](./panorama-23-sun.jpg) | ![Notte di pioggia](./panorama-23-rain.jpg) |

La dashboard consente di nascondere il panorama e ricorda la scelta nel browser. In assenza di colture attive il terreno resta vuoto. Il ripiego statico mantiene l’altezza di 144 px su mobile e 176 px su desktop.

## Salute e dispositivi

![Marchio, indice di salute e quattro stati dei sensori](./salute.jpg)

L’indice è una stima basata sugli avvisi e sulle semine e i trapianti ancora aperti nel giardino. Ogni avviso critico pesa 3, uno alto 2 e uno medio 1. L’indice resta indisponibile senza una base di calcolo. A 85, 79 e 49 punti il testo mostra rispettivamente Buono, Attenzione e Critico.

La soglia scelta per il segnale recente è di 15 minuti. Una misura richiede un dispositivo online, corrispondenza tra giardino e sensore, valore finito, data valida, fonte Tuya o ThingsBoard e indicazione esplicita di dato reale. I dati simulati restano fermi. La soglia regola solo il segnale visivo. I comandi dei dispositivi restano invariati.

Il marchio e gli anelli dei sensori usano SVG per evitare di caricare Three.js in ogni pagina o creare un contesto per sensore. Il marchio originale resta il ripiego. La lista irrigua disegna al massimo sei scene e conserva le icone nelle altre righe. Nelle prove il contatore non ha superato sei canvas.

## Prestazioni in Chrome su Mac

Panorama con pioggia, sette piante, sviluppo locale, scala 1. Per tre secondi si contano i fotogrammi con almeno una chiamata di disegno WebGL tra due richieste di animazione. La memoria è la stima dell’heap JavaScript della pagina rilevata a fine campione. Varia con la raccolta dei rifiuti.

| Finestra | Altezza panorama | FPS | Heap JS |
| --- | --- | --- | --- |
| Desktop 1200 × 790 | 176 px | 60,2 | 52,0 MiB |
| Emulazione 390 × 844 | 144 px | 60,1 | 30,1 MiB |
| Emulazione 844 × 390 | 144 px | 60,1 | 28,7 MiB |

Fuori schermo, zero chiamate di disegno in 6,04 secondi. Il tempo CPU cumulato di Chrome e dei suoi processi figli ha dato l’1,99% di un core, sotto il limite del 5%. L’heap a riposo era di 25,0 MiB. Il disegno è ripreso al ritorno nel viewport. Con `document.hidden` simulato e un evento `visibilitychange`, zero chiamate durante 1,2 secondi e ripresa alla riattivazione.

## Peso in produzione

**La dashboard supera l’obiettivo di 160 KB gzip.** I file JavaScript caricati su richiesta pesano 277.781 byte gzip complessivi sulla dashboard. I quattro file comuni pesano già 269.321 byte. Le pagine senza scene evitano questo costo. Il decoder Draco aggiunge circa 75 KB gzip al primo utilizzo dei modelli, oltre ai singoli GLB. Il conteggio JavaScript esclude questi asset.

| Gruppo di file | Byte gzip |
| --- | ---: |
| Scene 3D nei manifest iniziali di home pubblica e login | 0 |
| Salute | 270.786 |
| Panorama | 273.807 |
| Dashboard, file comuni contati una volta | 277.781 |
| Tutte le scene, file comuni contati una volta | 280.988 |

Per replicare, eseguire `npm run build` e poi `node scripts/measure-living-bundle.mjs` con lo stesso `NEXT_BUILD_DIR`. La misura usa il manifest webpack, gzip livello 9 per file e deduplicazione per percorso. Indica il costo dei moduli dinamici rispetto a una pagina che non li richiede. Restano da valutare la riduzione del runtime o un diverso budget prima del merge.

## Compatibilità

- Chrome ha mantenuto le icone e il gradiente con movimento ridotto o WebGL disabilitato. Nessun canvas o caricamento 3D osservato in questi due scenari. Dopo la perdita del contesto, l’icona del cuore è ricomparsa e il punteggio è rimasto visibile.
- WebKit 26.0 con Playwright ha mostrato il panorama a 390 e 844 px senza scorrimento orizzontale. Con movimento ridotto il punteggio è rimasto leggibile e le cinque icone meteo sono tornate statiche. Nessun errore di pagina.
- Firefox con Playwright si è bloccato all’avvio sul Mac anche con un profilo nuovo e un percorso temporaneo più corto. Compatibilità da verificare.
- Rimangono da provare Safari su iPhone e Chrome su Android fisico, compresi il consumo della batteria e i fotogrammi su hardware mobile.

## Controlli automatici

Build webpack di produzione completata, TypeScript senza errori, 559 test dell’app superati, inclusi i 31 di Interfaccia viva. In produzione locale la home e il login rispondono con HTTP 200 e la pagina di prova con HTTP 404. La [verifica A2](../interfaccia-viva-a2/README.md) documenta anche i modelli, le licenze e i limiti grafici alle dimensioni ridotte.
