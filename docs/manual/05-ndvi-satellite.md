# NDVI satellitare: leggere la vegetazione

Il NDVI aiuta a confrontare la vegetazione nelle immagini satellitari. Usalo per decidere dove approfondire un controllo, non per diagnosticare da solo una malattia.

## Dove andare e prerequisiti

Apri **NDVI satellitare** quando la voce è disponibile. Servono terreno correttamente localizzato e un servizio satellitare configurato. Se la voce manca, cerca NDVI nel menu. L’amministratore deve configurare un account Copernicus Data Space con accesso a Sentinel Hub. Non serve un account personale per ogni utente.

1. Comunica all’amministratore il nome del terreno e chiedi di attivare Sentinel Hub.
2. Dopo la conferma ricarica OrtoMio e apri NDVI. Seleziona il terreno e verifica confini, data dell’immagine e qualità dei dati.
3. Se la connessione funziona ma non trovi immagini utili, segnala terreno e periodo. Non inviare password.

### Per chi amministra OrtoMio

Accedi alla [dashboard Sentinel Hub](https://shapps.dataspace.copernicus.eu/dashboard/) con l’account autorizzato. In User Settings → OAuth clients scegli Create e segui la [guida Copernicus](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Overview/Authentication.html). Configura SH_CLIENT_ID e SH_CLIENT_SECRET nei segreti del server e applica la configurazione. In Configurazione satellite premi Aggiorna stato e Verifica connessione. Controlla la data della conferma e prova una lettura NDVI. Se il client viene rifiutato, controlla scadenza e credenziali.

## Consultare i dati

1. Scegli il terreno e controlla la posizione rappresentata.
2. Attendi il caricamento e leggi la data dell’immagine e la provenienza disponibili.
3. Usa **Panoramica** per il quadro generale e **Mappa NDVI** per localizzare le differenze.
4. In **Zone** controlla le aree; in **Trend Storico** confronta date coerenti; in **Aree Stress** individua i punti da verificare.
5. Considera eventuali limiti di copertura e qualità dell’immagine.
6. Confronta con osservazioni sul posto, meteo e altre misure prima di programmare un intervento.

## Quando intervenire

Quando un’area differisce dal suo andamento abituale, prima verifica immagine, coltura e condizioni reali. Una differenza può richiedere un sopralluogo: non indica automaticamente quale prodotto o quantità usare.

## Dato assente o vecchio

**Nessun dato NDVI reale disponibile** non significa NDVI zero. Non scegliere un terreno diverso per ottenere un numero qualsiasi. Controlla coordinate e servizio; se l’errore persiste, segnala pagina, data e messaggio al supporto.

## Limiti

L’analisi dipende dalla disponibilità del servizio satellitare. Le etichette sintetiche come “ottimale” sono interpretazioni del sistema, non una verifica universale della salute delle colture. Per la configurazione consulta [Integrazioni](./26-integration-api.md).

## Configurazione satellite · verifica dei dati

La voce **Configurazione satellite** è riservata agli amministratori. Se la connessione risulta disabilitata controlla il profilo. Comunica al supporto solo l’esito e l’orario della prova.

## NDVI satellitare · verifica dei dati

Controlla i confini del terreno e la data di acquisizione. Se la scena è coperta da nuvole o manca il dato, evita di interpretare il valore assente come indice zero.

## Verifica operativa · dicembre 2026

Se mancano le coordinate controlla prima il terreno. Un dato assente non equivale a NDVI zero. La verifica della connessione è riservata agli amministratori.

Un valore misurato di zero può essere valido. In assenza di pixel utilizzabili il pannello segnala l’indisponibilità. La percentuale di pixel mascherati non indica necessariamente la sola nuvolosità. Distingui gli errori di accesso al servizio da quelli di salvataggio nello storico.

## Verifica dei risultati

Aggiorna stato rimuove la conferma precedente. Se le credenziali sono rifiutate, richiedi una verifica della configurazione server. Un indice zero è valido se il pixel ha dati utilizzabili. La versione v3 esclude anche i pixel senza dati o difettosi.
