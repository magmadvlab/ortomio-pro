# Memoria agronomica dal campo alla pianta

Piano di correzione per OrtoMio Pro · 12 dicembre 2026
Stato iniziale — diagnosi disponibile, correzioni da eseguire. Base locale `358dd926`. [Verbale e limiti delle prove](../reports/2026-12-12-riuso-stagioni.md) · [Diagnostica](../../../scripts/audit-season-reuse.mjs).

## Obiettivo e regole di accettazione

Alla nuova semina deve essere possibile rispondere a tre domande. Che cosa è successo su questa superficie? Che cosa ha ricevuto questa coltura? Quali dati giustificano il consiglio di oggi? Per una pianta pluriennale serve anche il confronto con le campagne precedenti della stessa pianta.

| Livello | Continuità | Cosa cambia al passaggio di ciclo |
| --- | --- | --- |
| Azienda e appezzamento | Identità, particelle, analisi, meteo, riserve stimate, vincoli territoriali documentati | Verificare perimetro e superficie effettivamente coincidente |
| Filare o porzione | Cronologia di occupazione, impianto irriguo valido alla data e operazioni localizzate | Chiudere l’occupazione precedente senza cancellarla. Distinguere consociazioni e trapianti scalari |
| Ciclo colturale | Specie, varietà, fase, semina, raccolte e resa, anche oltre Capodanno | Un nuovo ciclo ha un proprio identificativo anche a parità di varietà |
| Individuo | Identità della pianta, posizione nel tempo, quote, osservazioni e raccolte | Conservare l’identità della perenne. Una sostituzione nella stessa posizione riceve un nuovo ID |

La campagna è un intervallo di rendicontazione configurabile. Il ciclo è un intervallo biologico. La data di registrazione può essere diversa dalla data di esecuzione. La memoria del suolo può attraversare questi confini. Le operazioni restano attribuite ai destinatari originari.

## Sequenza di lavoro

### P0 — Riprodurre e misurare prima di correggere

- [ ] Trasformare i casi diagnostici in test automatici che falliscono sul difetto. Conservare separatamente il risultato iniziale. Ripetere con Supabase isolato, due aziende, ruoli diversi e dati fittizi.
- [ ] Inventariare letture e scritture di Quaderno, timer, registrazione manuale, pianificatore, importazioni e ricalcolo. Verificare schema, limiti di paginazione, annullamenti e rettifiche.
- [ ] Acquisire conteggi, ID, somme per unità e impronte degli originali e delle quote. Preparare una copia ripristinabile e provarne il ripristino.

**Uscita** — distinguere per ogni problema il risultato del servizio, la scrittura realmente consentita dal database e ciò che appare nell’app.

### P1 — Bloccare le attribuzioni storiche errate

- [ ] In `plantRowSyncService`, nel provider Supabase e nella funzione SQL `save_plant_shares` verificare azienda, terreno, intervallo di presenza e destinazione alla data di esecuzione. Leggere la fonte autorizzata sul server. Controllare anche la prima ripartizione.
- [ ] Usare subito le prove temporali disponibili. Se mancano o sono contraddittorie, conservare l’operazione madre, sospendere le sole quote incerte e indicarne il motivo. Non usare il censimento odierno come prova storica.
- [ ] In `fieldRowPredictiveService` distinguere gli apporti al suolo dagli interventi sul ciclo attivo. Escludere attività pianificate, future o annullate. Invalidare la cache al cambio di ciclo e alla rettifica.
- [ ] Bloccare sovrascritture concorrenti e duplicati con controllo della revisione e transazione. Una ripetizione identica deve restituire lo stesso esito.

**Uscita** — nessuna delle tre operazioni del 30 ottobre va alla pianta del 2 novembre. Il solo storico della coltura uscente non fa sparire gli avvisi della nuova. Verificare le motivazioni, senza imporre un punteggio fisso.

### P2 — Ricostruire la storia delle occupazioni

- [ ] Verificare prima le entità esistenti in Quaderno, `fieldRowCropHistoryService`, `cropRotationService` e registri di orto, frutteto, oliveto e vigneto. Integrare solo i riferimenti e gli intervalli mancanti con migrazioni additive.
- [ ] Tracciare insediamento, trasferimento, fine presenza, sostituzione, raccolta parziale, estirpo e variazione di superficie. Definire inizio incluso e fine esclusa. Se due passaggi avvengono lo stesso giorno senza ora certa, richiedere riconciliazione.
- [ ] Distinguere quantità misurate, dichiarate, stimate e sconosciute. Conservare fonte, versione, unità, geometria e metodo di riparto validi all’esecuzione. Applicare isolamento aziendale anche a viste, RPC e allegati.

**Uscita** — ricostruire chi occupava una porzione a una data passata senza cambiare le quote quando si modifica il filare attuale.

### P3 — Riconciliare lo storico senza perdita di dati

- [ ] Generare prima un’anteprima per azienda con casi certi, ambigui, incongruenti e senza collegamento. Mostrare prova, destinatari, scostamenti e conseguenza prevista.
- [ ] Collegare in modo ripetibile i casi univoci su copia isolata. Per rettificare quote già assegnate conservare la versione precedente e registrare motivazione, autore e data. Nessuna correzione basata solo su nome o posizione.
- [ ] Verificare la conservazione per singolo prodotto e unità. Nei totali usare la madre una volta sola. Per analisi individuali usare soltanto le quote valide e rendere visibile l’eventuale parte senza destinatario.

**Uscita** — seconda esecuzione senza nuove scritture, originali invariati, nessuna attribuzione incerta automatica. Ogni differenza fra prima e dopo è spiegabile e reversibile.

### P4 — Riutilizzare l’acqua nel bilancio e nei confronti

- [ ] Separare in `RowWaterAdvice` e `advancedIrrigationService` acqua distribuita, quota stimata alla pianta e riserva residua del terreno. Integrare irrigazioni di campo, zona e filare senza sovrapposizioni. Usare soltanto superfici localizzabili.
- [ ] Considerare pioggia efficace, evapotraspirazione, efficienza, caratteristiche del terreno e misure disponibili. Esporre periodo, ipotesi e dati mancanti. Mantenere il percorso senza sensori. Se la riserva è ignota, evitare un riporto numerico arbitrario.
- [ ] Confrontare litri, mm, L/pianta e consumi per resa a parità di fase e copertura. Ricalcolare il nuovo turno con la portata attuale. Non riutilizzare direttamente i minuti dell’anno prima.

**Uscita** — 16 L su 20 piante restano 16 L totali e 0,8 L medi. Il cambio di coltura conserva la storia del terreno senza assegnare quei litri ai nuovi individui.

### P5 — Riutilizzare fertilizzazioni e analisi

- [ ] Collegare `RowFertilizerAdvice`, `notebookNutrients` e controlli nitrati alle applicazioni effettive. Sommare gli apporti per prodotto e forma dichiarata, inclusi reflui, sostanza secca e miscele. Distinguere superficie unica e superfici trattate ripetutamente.
- [ ] Tenere distinti apporti registrati, asportazioni stimate e disponibilità residua. Documentare unità, analisi, profondità, data e ipotesi del modello. Non sottrarre automaticamente l’intero fertilizzante dell’anno precedente dalla dose nuova.
- [ ] Collegare obiettivo, prodotto, metodo e porzione alla bozza. In assenza di dati adeguati mostrare i valori documentati e ciò che manca per un consiglio quantitativo.

**Uscita** — con più prodotti e due interventi sullo stesso terreno, nutrienti conteggiati una volta per applicazione. Nessuna falsa disponibilità residua con titolo, analisi o sostanza secca mancanti.

### P6 — Trattamenti, controlli ed efficacia

- [ ] Distinguere in `campaignNotebookService` avviso territoriale, esposizione documentata della coltura e vincolo di successione verificato. Caricare il periodo precedente necessario ai controlli anche se la vista mostra solo la campagna corrente.
- [ ] Conservare prodotto, sostanza attiva, avversità, dose, superficie, BBCH, data, revisione ed esito osservato. Collegare controlli successivi, foto e consulti solo quando autorizzati e riferibili allo stesso episodio.
- [ ] Non dedurre efficacia dall’assenza di segnalazioni. Non riproporre automaticamente il prodotto storico. Quando mancano dati di applicabilità, mostrare la verifica necessaria.

**Uscita** — trattamento del 30 ottobre e raccolta del 2 novembre con intervallo fittizio di sette giorni. Avviso pertinente su A, nessuno su B. Il cambio di specie non prova esposizione. Verificare anche annullamento, rettifica e data al limite.

### P7 — Rendere consultabile il confronto

- [ ] In Terreni, filare, Quaderno e schede pianta, albero e vite permettere di selezionare campagna, ciclo e fase. Mostrare storico, confronto, fonte, qualità dei dati e collegamento all’originale.
- [ ] Per le annuali confrontare cicli equivalenti, per le perenni lo stesso individuo. Evidenziare cambi di superficie, numero piante e dati incompleti. Mostrare “non confrontabile” quando manca un denominatore affidabile.
- [ ] Applicare i medesimi filtri a statistiche, stampe ed esportazioni senza duplicare madre e quote. Distinguere dati consultati per un avviso da dati inclusi nel totale di campagna.

**Uscita** — stessi totali in interfaccia ed export a parità di filtri. Un albero persistente mostra due campagne. Il sostituto non eredita la storia individuale.

### P8 — Collegare i consigli e verificarne l’esito

- [ ] Esporre a Centro operativo, Oggi e Planner AI lo stesso riepilogo autorizzato. Ogni suggerimento deve spiegare quali dati precedenti sono stati usati, quali esclusi e perché. Evitare archivi paralleli in `gardenMemoryService`.
- [ ] Confrontare scenari identici variando un solo dato storico alla volta. Un fatto pertinente cambia il consiglio per una ragione verificabile. Un’altra azienda, una pianta sostituita o una bozza non lo cambiano.
- [ ] Registrare separatamente proposta, decisione, esecuzione effettiva ed esito. Nessuna attività eseguita, movimentazione o dose definitiva senza conferma. Usare risposte AI simulate localmente.

**Uscita** — risalire dal consiglio alla fonte e dal risultato al consiglio originale. La ripetizione della conferma non crea una seconda operazione.

### P9 — Collaudo e chiusura tecnica locale

- [ ] Eseguire migrazioni su base isolata con prerequisiti documentati e su copia con storico. Verificare RLS, accesso revocato, due aziende, concorrenza, ripetizioni, connessione interrotta e recupero. Tenere distinto il blocco storico della migrazione 20260111000000.
- [ ] Provare con browser desktop e mobile un orto con successione, un filare misto, frutteto, oliveto e vigneto su due campagne. Includere anno solare, i tre calendari agrari, Capodanno e cambi di data in Europe/Rome.
- [ ] Rieseguire test mirati, suite di rilascio, TypeScript, build e controllo manuale. Registrare comandi, dati, esiti, omissioni e commit in un nuovo verbale. Aggiornare manuale, Masterdoc e stato di questo piano.
- [ ] Provare il ripristino. Disabilitare i nuovi consigli, tornare alle letture precedenti e annullare solo i collegamenti derivati del lotto interessato tramite versioni conservate. Confrontare gli originali con P0. Nessuna cancellazione dello storico.

**Chiusura** — nessun difetto aperto di isolamento, attribuzione, duplicazione o perdita. Ogni scenario deve avere un esito verificato. Le assunzioni agronomiche prive di validazione restano esplicite e non abilitano automatismi.

## Organizzazione

P0–P3 precedono l’uso dello storico nei suggerimenti. P4, P5 e P6 possono avanzare indipendentemente una volta verificati i collegamenti. P7 e P8 consumano gli stessi risultati. P9 chiude il lavoro locale. Per ogni fase eseguire implementazione, test, analisi, correzione, nuova prova, commit e aggiornamento del verbale. Solo dati fittizi e ambienti isolati. Nessun accesso alla produzione, push, merge o deploy previsto da questo piano.
