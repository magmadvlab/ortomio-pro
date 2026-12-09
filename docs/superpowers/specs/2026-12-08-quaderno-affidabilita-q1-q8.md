# Quaderno di campagna · Specifica di affidabilità Q1–Q8

8 dicembre 2026 · Avvio autorizzato · [Stato parziale e collaudo](../reports/2026-12-08-quaderno-affidabilita-q1-q8.md) · [Piano esecutivo](../plans/2026-12-08-quaderno-affidabilita-q1-q8.md) · [PR #180](https://github.com/magmadvlab/ortomio-pro/pull/180) al commit `c3b05199`

## Obiettivo e perimetro

Un titolare deve poter consegnare a chi controlla una campagna comprensibile anche fuori da OrtoMio Pro. Per ogni intervento deve risultare chi ha fatto cosa, quando, dove, in quale quantità e su quali documenti si basa la registrazione. Una rettifica deve lasciare ricostruibile la versione precedente. Un aggiornamento delle anagrafiche o delle regole non deve riscrivere il passato.

La prima consegna comprende Q1–Q5 e la configurazione minima delle regole necessarie. Q6 amplia la copertura territoriale e PAC. Q7 assiste nel riesame AMS per le campagne verificate. Q8 richiede un canale SIAN autorizzato. Ogni funzione si attiva separatamente. La validazione di un profilo non si estende agli altri.

Questa è una proposta di prodotto. La conformità normativa, la validità di una firma e l'accettazione di un formato richiedono riscontri esterni. Nessun invio, modifica in produzione o cambiamento della procedura di chiusura dell'account rientra in questa specifica.

## Base e raccordo con i documenti precedenti

La #180 comprende anagrafica, tre tipi di utilizzo, revisioni dei trattamenti, annullamenti, archivio degli orti con tutte le attività, avvisi G7, export v1 e condivisione selettiva. Il connettore SIAN è disabilitato. Le [prove della #180](../../quaderno/QDCA_VALIDAZIONE_CAMPO.md) hanno usato anche uno schema locale parziale e risposte simulate. Il collaudo Supabase completo e quello professionale restano aperti.

| Riferimento precedente | Prosecuzione in questa specifica |
|---|---|
| [Bozza Q1–Q4](2026-12-08-quaderno-q1-q4-requisiti.md), Q1 | Q1 per i tempi e Q5 per la conservazione. Il promemoria G7 presente parte dal giorno 23. La precedente ipotesi del giorno 20 è accantonata. |
| Vecchia Q2 | Q6 per il profilo e le regole. Le ipotesi su soglie, esoneri ed estensioni dei termini richiedono fonti applicabili. |
| Vecchia Q3 | Q2 per gli utilizzi, Q3 per concimi e irrigazione, Q4 per documenti e attrezzature. Riutilizzare `use_type` e i dati esistenti. |
| Vecchia Q4 e [analisi G1–G9](../../quaderno/QDCA_REG_2023_564_PIANO_SPEC.md) | Q1–Q5 estendono i flussi già implementati. Q7 e Q8 sono percorsi distinti. I codici G1–G9 conservano il significato originario. |

## Fonti e limiti di applicazione

Le pagine indicate per gli allegati sono quelle del PDF fornito. Le fonti vanno riconfermate alla data di attivazione, registrando eventuali modifiche e atti territoriali.

| ID | Riferimento | Impatto |
|---|---|---|
| F1 | [Reg. 1107/2009, art. 67](https://eur-lex.europa.eu/eli/reg/2009/1107/oj) e [Reg. 2023/564 consolidato, artt. 1–5 e allegato](https://eur-lex.europa.eu/legal-content/IT/TXT/PDF/?uri=CELEX%3A02023R0564-20251123) | Utilizzatori professionali, formato elaborabile, dati per utilizzo, tempi, richieste e committenti. L’XML CELLAR fornito contiene metadati e rinvia anche alla modifica 2025/2203. |
| F2 | [DM 30 dicembre 2025, art. 1](https://www.gazzettaufficiale.it/eli/id/2026/04/23/26A01955/SG), GU 94, PDF pp. 11–12 | Termine italiano del 31 dicembre 2026. Chiarire con fonte ufficiale il trattamento degli utilizzi pregressi prima di attribuire ritardi automatici. |
| F3 | [D.Lgs. 150/2012, art. 16, commi 3–4, testo pubblicato](https://www.gazzettaufficiale.it/eli/gu/2012/08/30/202/so/177/sg/pdf#page=55) | Annotazione, periodo di raccolta, quantità, avversità, responsabilità, fatture e conservazione. Verificare il testo vigente per ciascun rilascio. |
| F4 | [DM 17 giugno 2026, GU 172](https://www.gazzettaufficiale.it/eli/id/2026/07/27/26A03699/SG), PDF pp. 3–6, 12, 19–20, 34–37 | Condizionalità e requisiti minimi secondo il beneficiario e gli impegni. CGO 1, 5, 7, 8 e BCAA 6. |
| F5 | AGEA, istruzioni operative 121/2026, prot. 0100654 del 4 dicembre 2026, `` 15.2 e 16.3–16.5, PDF pp. 44–48 e 51–65 | Procedura AMS per le domande interessate nella campagna 2026. Manuale Agrifoto e linee guida richiamati a p. 65 da acquisire separatamente. |
| F6 | [Reg. 2026/148, art. 1 punto 3 e art. 2](https://eur-lex.europa.eu/legal-content/IT/ALL/?uri=CELEX%3A32026R0148) | Dal 2026 viene soppressa una specifica voce della domanda geospaziale PAC. Resta distinto il registro di F1. |
| F7 | [AGEA 21371/2024, `` 6.1–6.2](https://www.agea.gov.it/portale-apigw/documents/d/agea/agea-21371-14-3-24-a-opr_circolare-coord-_-campagna-2024_final#page=9) | Riferimento storico sulle dieci sezioni del QDCA. Per l’invio usare solo specifiche e autorizzazioni aggiornate. |

## Contratto comune

- **Esiti indipendenti.** Mostrare separatamente salvataggio, completezza per profilo, avvisi sui termini e stato della trasmissione. «Salvato» richiede conferma del server. I dati in attesa di sincronizzazione restano riconoscibili. «Da verificare» include causa, riferimento e azione. Evitare giudizi automatici di conformità o sanzioni.
- **Un solo fatto per intervento.** Conservare chiave di origine, azienda, orto, evento, revisione, autore autenticato, istante server e motivo delle variazioni. Il planner può generare un promemoria. Solo l’esecuzione registrata alimenta il registro. Un nuovo tentativo dopo un’interruzione restituisce l’esito originale.
- **Qualità del dato.** Un campo sconosciuto resta nullo con il motivo. Distinguere zero, assente e non applicabile. Una lacuna documentale genera una segnalazione e permette di salvare il fatto. Rifiutare dati strutturalmente invalidi, riferimenti estranei all’azienda e operazioni non autorizzate.
- **Regole riproducibili.** Ogni valutazione conserva identificativo e versione della regola, periodo di validità, dati rilevanti e fonte. Usare giorni civili in `Europe/Rome` e istanti server in UTC. Un nuovo calcolo è distinguibile dall’esito originario.
- **Interfaccia.** In Oggi mostrare le attività da verificare con collegamento alla riga. In Quaderno offrire filtri per campagna, appezzamento e problema, con dettaglio della regola e correzione motivata. Da Terreni aprire lo storico della parcella. In Export distinguere copia per controllo, copia per committente ed eventuale invio. Conservare filtri e contesto tornando dalle pagine annidate. Stessi esiti da mobile, desktop, planner, modulo diretto e API.

## Requisiti e prove di accettazione

### Q1 · Registrazione, raccolta e passaggio al digitale — F1, F2, F3

**Q1.1** Registrare utilizzo, prima annotazione con fonte e attendibilità, supporto iniziale, eventuale conversione elettronica e creazione server. Una data dichiarata durante un import rimane distinta dalla data server. Per le righe storiche senza prova restituire «da verificare».

**Q1.2** Separare annotazione tempestiva, limite nazionale entro il periodo della raccolta e comunque entro 30 giorni, e conversione ordinaria entro 30 giorni per registrazioni nate in altro formato. Avvisare all’esecuzione e prima della raccolta pertinente. La previsione guida il promemoria, da sola non prova un ritardo. Considerare raccolte scalari, coltura e area interessata. Conservare il richiamo G7 dal giorno 23 ove applicabile. Il tempo di carenza rimane un controllo distinto. Nessuna proroga annuale selezionabile senza fonte validata.

**Q1.3** Import CSV e XLSX con anteprima, mappatura delle unità, provenienza, scarti per riga e conferma esplicita. Ignorare formule attive e macro. Identificare repliche per azienda, origine e riga. Chiedere riconciliazione se una riga cambia o due fonti descrivono lo stesso evento. Nessuna retrodatazione o classificazione automatica dell’intero 2026.

**A1** Con esecuzione il 2 giugno e raccolta prevista l’8, l’avviso compare prima dell’8. Cambiare previsione aggiorna il promemoria. Provare giorni 22, 23, 30, 31, cambio d’ora, piano privo di esecuzione, annullamento e import ripetuto. Confermare che nessun avviso diventi una riga esportata.

### Q2 · Quantità, identificazione e impiego — F1, F3

**Q2.1** Conservare estensione della coltura, superficie trattata e frazione identificabile, quantità e unità originali, base del calcolo, totale in kg o L e dose normalizzata. Distinguere miscela e formulato. Evitare conversioni massa-volume prive di densità documentata. Arrotondare in presentazione. Segnalare incongruenze tra totale dichiarato, dose, area e scarico senza duplicare movimenti.

**Q2.2** Memorizzare riferimento del piano colturale e campagna se disponibili. Per metodi alternativi conservare valori strutturati, fonte e motivazione. Verificare coordinate, riferimenti catastali o identificativo documentato secondo il metodo e le disposizioni applicabili. Una scelta nel menu da sola lascia la riga incompleta.

**Q2.3** Applicare i dati pertinenti ai tre usi. Per superfici conservare ettari e dose per ettaro, per ambienti chiusi identificativo e volume o superficie effettivi, per sementi quantità e base kg, t o numero. Distinguere lotto sementi e lotto formulato. Collegare numero di autorizzazione, avversità, fonte e versione dell’etichetta alla data dell'uso. Valutare ora, EPPO, BBCH e lotto secondo il contesto. Se l’etichetta non è verificabile, indicarlo.

**A2** Con 2 ha di coltura, 0,5 ha trattati a nord e dato sintetico di 2 L/ha, i tre formati riportano 1 L totale. Verificare posizione GPS vuota, deposito senza ora quando irrilevante, dose molto piccola per seme e cambio di utilizzo senza residui di campi precedenti.

### Q3 · Concimi e irrigazione — F4, F7

**Q3.1** Per i casi CGO 1 applicabili conservare parcella, superficie per coltura, coltura, data, tipo e denominazione del concime, percentuale di fosforo e totale con unità. Includere le categorie interessate con titolo di P dichiarato. Preservare titolo, base chimica e unità di etichetta, distinguendo P da P₂O₅. Esportare N e K se disponibili. Gestire la comunicazione sostitutiva del centro di consulenza con destinatari, copia e verifica dei presupposti.

**Q3.2** Per irrigazioni e fertirrigazioni collegare superficie, volume, fonte, eventuale concessione e scadenza, con riferimento univoco all’apporto di concime. Rendere esplicito il profilo che richiede ciascun dato. Mantenere la registrazione possibile in attesa della verifica.

**A3** Per una distribuzione parziale controllare totale e titolo in interfaccia e file. Provare P assente, zero esplicito, solo P₂O₅, prodotto liquido senza densità, documento sostitutivo incompleto e fertirrigazione rappresentata una sola volta nei totali nutrizionali.

### Q4 · Documenti, responsabilità e committenti — F1, F3, F4

**Q4.1** Distinguere titolare, esecutore, compilatore, delegato e committente. Un operatore censito non ottiene accesso automatico. Collegare documenti privati versionati a soggetto, campagna, macchina o intervento, con autore, validità, impronta, motivo di sostituzione e permessi minimi.

**Q4.2** Gestire fatture, patentini, deleghe, eventuale notifica per compilazione CAA, sottoscrizione annuale ove prevista e, per ogni lavoro esterno, scheda del contoterzista oppure annotazione controfirmata. Conservare il documento sottoscritto e la sua versione. Un semplice clic di presa visione non attesta la validità della firma.

**Q4.3** Separare controllo funzionale, regolazione aziendale annuale con data e volumi per tipologia colturale ed eventuale certificato sostitutivo valido. Verificare operatore e macchina alla data di utilizzo.

**Q4.4** Consentire al titolare di produrre copie complete delle sole operazioni del committente anche oltre 100 righe, con nuova autorizzazione quando necessaria. Mantenere limiti per singola richiesta, revoca, scadenza e registro degli accessi. Gli allegati privati restano esclusi salvo assegnazione espressa. L’archiviazione revoca i link attivi e conserva l’esportazione del titolare.

**A4** Due committenti nella stessa giornata, 101 interventi per il primo, una rettifica e una revoca. Verificare conteggi, isolamento e assenza di documenti estranei. Un patentino oggi scaduto ma valido quel giorno mantiene il proprio esito storico.

### Q5 · Conservazione ed esibizione — F1, F3, F4

**Q5.1** Conservare per revisione l’identità aziendale, CUAA, appezzamento, coltura, operatori, macchina e regole rilevanti alla data dell’evento. Estendere la tracciabilità alle sette attività, incluse semine e trapianti provenienti da più fonti. Per il pregresso qualificare i riferimenti ricostruiti o incerti. Vietare cancellazioni distruttive dello storico anche tramite richieste dirette.

**Q5.2** Produrre da una lettura coerente PDF, CSV e JSON `ortomio-notebook-v2` e un indice con periodo, ambito, versioni, conteggi e impronte. Continuare a leggere i file v1. Distinguere righe valide, annullate e revisioni. Consentire più campagne e orti archiviati. La scorciatoia degli ultimi 12 mesi resta disponibile.

**Q5.3** Registrare richieste dell’autorità, ricezione, ambito, formato e consegna. Per la richiesta elettronica anticipata nei casi dell’art. 4 applicare il termine più vicino tra conversione e 10 giorni lavorativi, con calendario verificato. Negli altri casi sollecitare la consegna tempestiva. Prevedere conservazione del registro almeno per i tre anni successivi all’anno di intervento e fatture per tre anni. Documentare consegna al titolare e ripristino senza automatizzare cancellazioni.

**A5** Cambiare CUAA di prova, dividere la parcella, rettificare durante un export di oltre 500 righe, archiviare l’ultimo orto e ripristinare database e allegati in ambiente isolato. Confrontare contenuti storici, revisioni, conteggi e impronte dei file originali. Escludere duplicati, omissioni e accessi tra aziende.

### Q6 · Regole territoriali e profilo PAC — F3, F4, F6

**Q6.1** Selezionare per utilizzatore, destinazione del raccolto, anno, regione, organismo pagatore, interventi, impegni e superficie. Tenere distinte registrazione professionale, condizionalità e requisiti minimi. Ogni deroga richiede fonte, territorio, periodo e condizioni provate. Una regola scaduta, assente o controversa produce una richiesta di verifica.

**A6** Stessa operazione su due profili, una diversa campagna e una deroga scaduta. Mostrare le ragioni dell’esito e riprodurre la versione precedente. Nessun esonero ricavato dal nome dell’orto, dalla sola superficie o dalla sola assenza di domanda PAC.

### Q7 · Fascicolo di riesame AMS — F4, F5

**Q7.1** Collegare comunicazione, data e termine effettivo, intervento, esito ufficiale, identificativo dichiarato, mappa, pratiche e prove. Distinguere osservazioni agronomiche interne da esiti ufficiali. Per ciascun controllo indicare prove obbligatorie, raccomandate e ausiliarie. Esportare un fascicolo di supporto e registrare ricevute del canale ufficiale.

**A7** Confrontare prato a p. 51 e copertura BCAA 6 a p. 58. Dove Agrifoto è obbligatoria una foto generica lascia la prova incompleta. Separare finestra di osservazione e periodo di impegno. Per la differenza tra 1° e 15 settembre nelle fonti mostrare «da verificare» finché manca una decisione documentata per il territorio.

### Q8 · Interoperabilità SIAN — F6, F7

**Q8.1** Confrontare i dati disponibili con il tracciato vigente e le dieci sezioni storiche. Prima dell’attivazione acquisire canale, deleghe, specifiche, ambiente di prova e riscontri del soggetto abilitato. In assenza di questi elementi mantenere disabilitati gli invii. La generazione di un file interno non produce una ricevuta.

**A8** In ambiente autorizzato simulare o provare secondo il protocollo invio, scarto, correzione, risposta persa, riconciliazione e revoca della delega. Nessun doppio invio dopo una risposta incerta. Lo stato «accettato» richiede una ricevuta ufficiale verificabile. Separare sempre simulazioni e dati reali.

## Criterio di uscita

Per la prima consegna sono richieste A1–A5, prove su staging completo con accessi reali di test, recupero da backup e ricostruzione di una campagna campione da parte di agronomi e CAA. Registrare profilo, data, esito e limiti residui. Se il profilo non è validato, esplicitare la copertura parziale. A6–A8 hanno verifiche autonome e non autorizzano operazioni esterne.
