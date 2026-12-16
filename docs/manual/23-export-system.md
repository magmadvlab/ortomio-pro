# Export: scaricare dati del terreno corretto

L’esportazione produce un file con un insieme preciso di dati. Prima di scaricare scegli terreno, contenuto e periodo; dopo il download controlla che il file corrisponda alla richiesta.

## Dove andare

Apri **Export**. La pagina è intitolata **Export autorizzato**. Serve una sessione valida e l’accesso ai dati scelti.

## Passo per passo

1. In **Orto autorizzato** seleziona il terreno. La pagina può proporre inizialmente il primo disponibile.
2. Scegli il **Dataset**, cioè il contenuto: **Orto**, **Attività**, **Diario**, **Trattamenti**, **Dossier**, **Quaderno di campagna** oppure **Registro fitosanitario**.
3. Compila **Dal** e **Al** per limitare il periodo. Controlla che la data finale non preceda quella iniziale.
4. Scegli **CSV stabile** per lavorare con una tabella, oppure **PDF paginato** per leggere e condividere un documento. Per Quaderno e Registro fitosanitario puoi scegliere anche **JSON strutturato**.
5. Premi **Esporta** per il formato scelto.
6. Attendi il download. Se compare un errore, leggilo prima di ripetere.
7. Apri il file e verifica terreno, periodo, colonne o sezioni e numero di registrazioni.

## Quale contenuto scegliere

**Orto** contiene una configurazione ridotta. **Attività** riguarda task e operazioni. **Diario** esporta in CSV e PDF gli eventi attivi del terreno, compresi quelli automatici salvati. Entrambe le date selezionate sono incluse. Ogni riga riporta l’identificativo e la revisione corrente. Due interventi con lo stesso titolo e data possono avere identificativi diversi. Le correzioni precedenti e gli annullamenti restano nello storico. **Trattamenti** riguarda il relativo registro. **Dossier** raccoglie evidenze di certificazione disponibili.

Un CSV può essere aperto con un foglio di calcolo. Controlla separatori, date e unità prima di modificare o aggregare i dati.

## Quando intervenire

Prima di una riunione, una verifica o una consegna documentale, dopo avere controllato i registri. Per periodi diversi genera richieste distinte e usa nomi riconoscibili quando archivi i file.

## Errori e limiti

L’export è per un singolo terreno. Non rappresenta un backup completo dell’account. L’operazione richiede anche la registrazione del download nello storico di controllo: se questo passaggio fallisce, il file può non essere prodotto.

Dati demo e simulazioni non sono evidenze certificative. Un file vuoto può dipendere da periodo, terreno o dati assenti; non prova che l’app abbia perso lo storico.

## Quaderno e registro fitosanitario

Dal [Quaderno di campagna](./47-quaderno-campagna.md) scegli **Esporta** per riprendere orto e anno. Il file comprende tutti gli appezzamenti dell’orto. Scegli **Quaderno di campagna** per tutte le operazioni o **Registro fitosanitario** per i soli trattamenti. Nei PDF controlla anche i riferimenti a campo e filare, quando presenti. Per vedere gli annullamenti attiva **Includi trattamenti annullati e motivi**. Ogni riga riporta la versione disponibile al momento del download. Puoi consultare le versioni precedenti nel Quaderno.

Per questi due contenuti puoi usare anche **JSON strutturato**. Lo schema scaricabile dalla pagina Export corrisponde alla versione scelta. Il formato è interno a Orto Mio Pro. Verifica con il tuo CAA quale tracciato accetta. Il download non trasmette dati ad AGEA. Proteggi i file perché possono contenere CUAA, nominativi e patentini.

### Misura 10.1.1 – Produzione integrata (Basilicata)

Apri **Quaderno → Stampe → Misura 10 – Produzione integrata (Basilicata)**. Il PDF usa l’orto e la campagna selezionati. Controlla anagrafica, superfici e cicli colturali, operazioni, trattamenti, fertilizzazioni, irrigazioni, raccolte, magazzini e macchine. I movimenti di magazzino sono riferiti alla campagna. Le giacenze sono quelle consultate al momento della stampa.

Il PDF indica quali sezioni sono senza dati oppure non disponibili. È un prospetto OrtoMio per consultare le registrazioni aziendali. Verifica con il tuo CAA la documentazione applicabile all’impegno. [Avviso regionale Misura 10.1.1](https://europa.regione.basilicata.it/feasr/bando-misura-10-1-1-annualita-2022/)

### SRA01 – Produzione integrata (Basilicata)

Apri **Quaderno → Stampe → SRA01 – Produzione integrata (Basilicata)**. Il prospetto usa l’orto e la campagna selezionati e riporta i riferimenti del bando regionale 2026. La sezione SQNPI elenca i documenti del fascicolo identificati dal titolo o dalla categoria e pertinenti all’annualità. Controlla anche avvicendamento, protocolli registrati, irrigazioni, difesa, fertilizzazioni e movimenti. Il PDF serve a consultare le registrazioni aziendali. L’adesione SQNPI e la domanda di pagamento seguono le procedure del bando. [Bando SRA01 Basilicata 2026](https://basilicatacsr.it/bando-csr/sra01-produzione-integrata-annualita-2026/)

### Dati integrativi e copia privata

Controlla il periodo e la casella **Versione 2**, preselezionata per il Quaderno e il registro privati. Serve il database aggiornato. Lo schema `ortomio-notebook-v2` aggiunge totali calcolati, dati dichiarati e riferimenti storici. Le righe precedenti all’attivazione possono avere riferimenti mancanti. Verificale sugli originali. La versione 1 resta disponibile per compatibilità e non comprende le integrazioni.

Quando disponibili, i file estesi riportano codice intervento, collegamento all’operazione, ruolo, verifica della giacenza, cicli e data dell’ultima revisione del trattamento. Il JSON conserva il numero di registrazione come testo. Importa anche la colonna corrispondente del CSV come testo per conservare gli zeri iniziali.

In **Riunisci i file di più orti** spunta tutti e soli gli orti della stessa azienda. Controlla le date e la scelta degli annullati, poi premi **Scarica ZIP degli orti selezionati**. Apri `indice.json` e confronta nomi, identificativi e conteggi. Ogni orto ha un JSON versione 2 separato. Se una lettura o una verifica fallisce, lo ZIP viene interrotto. Scarica separatamente gli allegati.

**Scarica ZIP privato** usa tutte le campagne dell’orto, indipendentemente dal periodo selezionato. Comprende CSV, PDF, JSON, revisioni disponibili, importazioni, pratiche e indice con impronte SHA-256. Contiene dati personali. Conservalo in un luogo protetto e scarica a parte i documenti originali da **Quaderno → Controlli**. Se superi il limite di 4 MB dello ZIP, esporta i singoli periodi. I file per periodo contengono le operazioni, senza lo storico completo dello ZIP.

### Per un controllo

Con **PDF per controllo** o **JSON leggibile da macchina** scarichi il registro fitosanitario degli ultimi dodici mesi fino a oggi, inclusi i trattamenti annullati. Questi pulsanti usano un periodo proprio, indipendente dalle date del modulo.

### Per un committente

1. Scegli un orto attivo e vai in **Accesso per il committente**. Imposta le date e spunta i trattamenti dell’incarico. Se ci sono più di 1.000 risultati, restringi il periodo.
2. Scegli una scadenza da 1 a 365 giorni. Il nome è un promemoria per te. Chi possiede il link può usarlo senza account.
3. Premi **Crea link**, copialo subito e invialo solo al destinatario. Il link consente di scaricare PDF, CSV e JSON delle righe selezionate ancora valide nel periodo. Sono esclusi annullati, CUAA, dati dell’operatore, patentino e note. Ogni download è tracciato.
4. Usa **Revoca** per interrompere l’accesso. Anche l’archiviazione dell’orto revoca i link. I file già scaricati restano al destinatario.

Se apri un altro link nella stessa scheda, il download riguarda l’ultimo link valido aperto. Con un link incompleto i pulsanti vengono nascosti. Verifica le righe nel file prima di conservarlo. Il link dà accesso alla copia del registro. Gli allegati originali restano privati e vanno gestiti separatamente. La traccia del download non identifica chi ha aperto il link.

## Conservazione

Il Quaderno non prevede cancellazione automatica dei trattamenti e delle revisioni. Le registrazioni protette impediscono anche la cancellazione a cascata dell’orto o dell’account associato. Per una richiesta di cancellazione occorre valutare gli obblighi di conservazione applicabili.

Per gli utilizzatori professionali, l’[articolo 67 del regolamento (CE) 1107/2009](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX%3A32009R1107) prevede almeno tre anni per i registri dei prodotti fitosanitari utilizzati. Concorda con il consulente la decorrenza e gli eventuali termini più lunghi per la tua azienda. Conserva copie periodiche protette e verificabili.

## Export · verifica dei dati

Prima di esportare verifica azienda, profilo e date. Nel dettaglio delle fertilizzazioni SRA01 confronta la superficie trattata con quella dichiarata. Dopo uno storno verifica anche la sezione movimenti, dove rimangono impiego e reintegro.

## Verifica operativa · dicembre 2026

Confronta il periodo e gli identificativi nei file scaricati. Lo ZIP globale può includere anche record annullati, riconoscibili dallo stato. Il JSON della Timeline segue i filtri della vista. Per le lavorazioni mostrate solo nella cronologia consulta il registro di origine.

Per SRA01 indica la **Parcella dichiarativa** nell’unità produttiva e verifica la zona nitrati e i riferimenti catastali. Il codice interno non sostituisce la parcella dichiarativa. Se più cicli sono attivi sulla stessa unità, controlla il periodo prima di usare i dati. Un documento associato a Certificazioni → SQNPI viene individuato anche con titolo generico. Verifica campagna e validità. La Misura 10.1.1 riporta il riferimento alla proroga 2022.

## Esportazioni del Quaderno per delega

Nel Quaderno verifica orti autorizzati, periodo e validità della delega. Per una richiesta cumulativa occorre accesso a ciascun orto. In caso di revoca aggiorna la selezione. L’archivio contiene dati strutturati e riferimenti alle prove disponibili. I documenti originali rimangono riservati al titolare. Conserva la ricevuta dell’eventuale consegna separatamente.

## Interpretare i controlli del Quaderno

Nel Quaderno di campagna completo, JSON, CSV e PDF riportano i motivi di sospensione del confronto sui reflui per i movimenti incerti. Le revisioni riportano la classificazione, la fonte, l’origine e la data. Il totale dei nutrienti di tutti i prodotti e il bilancio dei soli reflui hanno perimetri diversi.

Un intervento che riguarda più campi rimane una sola voce. Verifica le quote nei dettagli delle superfici della versione 2 e attivane la stampa. Nel CSV del confronto tecnico le osservazioni distinguono lo storico dei singoli campi.
