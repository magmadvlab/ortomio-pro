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

**Orto** contiene una configurazione ridotta. **Attività** riguarda task e operazioni. **Diario** riguarda il registro giornaliero. **Trattamenti** riguarda il relativo registro. **Dossier** raccoglie evidenze di certificazione disponibili.

Un CSV può essere aperto con un foglio di calcolo. Controlla separatori, date e unità prima di modificare o aggregare i dati.

## Quando intervenire

Prima di una riunione, una verifica o una consegna documentale, dopo avere controllato i registri. Per periodi diversi genera richieste distinte e usa nomi riconoscibili quando archivi i file.

## Errori e limiti

L’export è per un singolo terreno. Non rappresenta un backup completo dell’account. L’operazione richiede anche la registrazione del download nello storico di controllo: se questo passaggio fallisce, il file può non essere prodotto.

Dati demo e simulazioni non sono evidenze certificative. Un file vuoto può dipendere da periodo, terreno o dati assenti; non prova che l’app abbia perso lo storico.

## Quaderno e registro fitosanitario

Dal [Quaderno di campagna](./47-quaderno-campagna.md) scegli **Esporta** per riprendere orto e anno. Il file comprende tutti gli appezzamenti dell’orto. Scegli **Quaderno di campagna** per tutte le operazioni o **Registro fitosanitario** per i soli trattamenti. Nei PDF controlla anche i riferimenti a campo e filare, quando presenti. Per vedere gli annullamenti attiva **Includi trattamenti annullati e motivi**. Ogni riga riporta la versione disponibile al momento del download. Puoi consultare le versioni precedenti nel Quaderno.

Per questi due contenuti puoi usare anche **JSON strutturato**. Lo schema scaricabile dalla pagina Export identifica la versione `ortomio-notebook-v1`. Il formato è interno a Orto Mio Pro. Verifica con il tuo CAA quale tracciato accetta. Il download non trasmette dati ad AGEA. Proteggi i file perché possono contenere CUAA, nominativi e patentini.

### Per un controllo

Con **PDF per controllo** o **JSON leggibile da macchina** scarichi il registro fitosanitario degli ultimi dodici mesi fino a oggi, inclusi i trattamenti annullati. Questi pulsanti usano un periodo proprio, indipendente dalle date del modulo.

### Per un committente

1. Scegli un orto attivo e vai in **Accesso per il committente**. Imposta le date e spunta i trattamenti dell’incarico. Se ci sono più di 100 risultati, restringi il periodo.
2. Scegli una scadenza da 1 a 365 giorni. Il nome è un promemoria per te. Chi possiede il link può usarlo senza account.
3. Premi **Crea link**, copialo subito e invialo solo al destinatario. Il link consente di scaricare PDF, CSV e JSON delle righe selezionate ancora valide nel periodo. Sono esclusi annullati, CUAA, dati dell’operatore, patentino e note. Ogni download è tracciato.
4. Usa **Revoca** per interrompere l’accesso. Anche l’archiviazione dell’orto revoca i link. I file già scaricati restano al destinatario.

## Conservazione

Il Quaderno non prevede cancellazione automatica dei trattamenti e delle revisioni. Le registrazioni protette impediscono anche la cancellazione a cascata dell’orto o dell’account associato. Per una richiesta di cancellazione occorre valutare gli obblighi di conservazione applicabili.

Per gli utilizzatori professionali, l’[articolo 67 del regolamento (CE) 1107/2009](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX%3A32009R1107) prevede almeno tre anni per i registri dei prodotti fitosanitari utilizzati. Concorda con il consulente la decorrenza e gli eventuali termini più lunghi per la tua azienda. Conserva copie periodiche protette e verificabili.
