# Quaderno 2027 — Specifica persistenza condivisa

## Aggiornamento del 12 dicembre 2026

La PR #191 estende il registro condiviso con impostazioni per orto e nota DDT aziendale. Due schede che modificano preferenze diverse devono conservare entrambe le modifiche. I 22 valori devono essere riletti dopo il salvataggio. I cambi di preferenza non devono riscrivere gli interventi, i movimenti o i DDT emessi. Le stampe rispettano la campagna e i filtri senza sommare due volte le superfici.

## Base storica dell’intervento

Data: 2026-12-11. Stato: implementata sul branch dedicato; collaudo e consegna tracciati nel verbale. Base: PR #184, merge 3cbeb36b7b9d6841e17193d6eb2a525ca188ba96.
## Evidenze al commit di partenza
NotebookCadastre.tsx e CycleReferences.tsx scrivono localStorage; HomogeneousPlanAreas.tsx mantiene fertilizzazione locale e irrigazione ibrida. productionCycleStorage.ts e ProductionUnitCycles.tsx usano notebook_production_cycles e notebook_delivery_sites; useNotebookMonitoring.ts importa record legacy. useNotebookMaterials/useSeedStock/useSeedlingStock richiedono flag supabase; useFertilizerStock usa cloud salvo browser. Verificare configurazione effettiva senza accedere a produzione. Le policy delle migrazioni 20261209232000/233000/234000 sono owner-based.
## Stato visibile del Quaderno
Il modulo verificato usa la maturità stabile nel catalogo applicativo. Il menu, la pagina del Quaderno, le due landing e il manuale presentano lo stesso stato.

## Requisiti
R1 Supabase fonte autorevole per registrazioni; browser solo cache, bozze, coda e backup legacy. Errori remoti non devono produrre falsi successi locali.
R2 Riutilizzare farm registry, gardens, farm_parcels, cicli e programmi. Prima di introdurre farm_id o membership verificare schema e autorizzazioni esistenti; non ampliare accesso implicitamente. RLS e RPC verificano identità, ruolo, orto attivo e appartenenza di tutti i riferimenti; negare cross-tenant anche con UUID noti. Lettura archiviati secondo policy esistente.
R3 Catasto: identità normalizzata comune/Belfiore, foglio, particella, sezione, subalterno; assegnazioni a cicli senza duplicare cicli. Vincoli transazionali su superfici positive e sovrapposizioni; serializzare modifiche concorrenti. Conservare riferimenti storici.
R4 Rotazioni: prospetti per campagna e criterio, riferimenti ai cicli e alle assegnazioni condivise; aggiornamento idempotente o revisione esplicita.
R5 Fertilizzazione: aree e collegamenti ai cicli, piano comune, coltura, campagna, dati dichiarati suolo/impianto. Nessun movimento di magazzino generato dal piano.
R6 Importazione: inventario chiavi per account/orto/campagna, snapshot originale con checksum, dry run, mappatura UUID legacy -> canonico, conflitti espliciti, record invalidi in quarantena. Mai sovrascrivere divergenze automaticamente. Idempotenza server per tenant e sorgente; transazione per aggregato; verifica rilettura prima di marcare completato. Conservare backup protetto; non cancellare dati browser automaticamente. Importazione da ogni postazione di origine; nessuna promessa di recupero da browser non disponibili.
R7 Magazzini: distinguere movimenti già contabilizzati da quelli pendenti; mantenere riferimenti operazioni e lotti; verificare saldo per prodotto/unità, evitare doppio scarico. Attivare cloud solo dopo riconciliazione. Riutilizzare RPC esistenti.
R8 Stampe, export, controlli e navigazione devono leggere la fonte condivisa. Documenti multi-orto richiedono verifica del modello aziendale.
R9 Concorrenza: vincoli DB, idempotency key stabile, revisioni o confronto versione, rollback atomico; nessun last-write-wins implicito.
## Accettazione
Due browser e due utenti autorizzati; due aziende isolate; ruolo sola lettura; orto archiviato; replay 3 volte; rete interrotta; conflitto UUID e identità naturale; FK cross-tenant; superfici concorrenti; saldi invariati; PDF coerenti; campagne storiche preservate. Test SQL su PostgreSQL/Supabase isolato, unitari e build. Nessun accesso o modifica DB produzione, nessun merge/deploy automatico. Eventuale staging solo se esplicitamente isolato.
## Fonti
docs/superpowers/plans/2026-12-09-quaderno-macrovoci.md; PR #184; componenti e migrazioni citati sopra.

Il verbale P0 identifica ruoli, assegnazioni e titolarità già presenti. L’accesso condiviso richiede una delega verificata per ciascun orto.

## Comportamento verificabile sul branch

Il registro condiviso conserva particelle, assegnazioni, cicli, sedi, rotazioni e aree per orto. I moduli inviano la revisione aperta dall’utente. Il database confronta la versione e serializza gli aggiornamenti di superfici. Le rotazioni mantengono le fasi salvate anche quando cambiano le assegnazioni. Una modifica alla coltura del piano o alle date dei cicli deve rispettare le aree già registrate.

Una delega richiede un membro attivo, un ruolo nella stessa organizzazione, un’assegnazione esplicita e i permessi sulla risorsa. Il fascicolo aziendale richiede un collegamento esplicito al profilo azienda e l’accesso agli orti interessati. Il titolare può recuperare gli archivi di ciascuna postazione da Controlli. I conflitti conservano i byte originali e impediscono l’attivazione del magazzino interessato.

Il prospetto PDF e le esportazioni con registri includono le fonti condivise. Il catasto è indicato come attuale. Le rotazioni riportano la campagna storica. La copia ZIP privata conserva anche dati strutturati e copie di recupero. Il collaudo interessa i prerequisiti del Quaderno, come concordato l’11 dicembre. Il verbale registra l’esito distinto della ricostruzione dell’intera piattaforma.

Consegna P9 completata nella [PR draft #186](https://github.com/magmadvlab/ortomio-pro/pull/186).

## Consolidamento con le produzioni in ingresso e le elaborazioni

La PR #186 comprende le produzioni in ingresso, gli import CSV del piano, le impostazioni, le elaborazioni e i profili di stampa della #185. La stampa Catasto usa particelle e assegnazioni canoniche e include le rotazioni salvate. I prospetti regionali restano circoscritti alle unità selezionate. La copia ZIP comprende anche partite in ingresso, storico importazioni e impostazioni dell’orto.

## Operazioni esportate e raccolte per il DDT

Le operazioni devono comparire una volta nei documenti standard e nella copia ZIP dell’orto. Una raccolta con quantità e unità diventa origine del DDT. Le raccolte storiche incomplete richiedono completamento esplicito.

## Elaborazioni del Quaderno

Un’irrigazione registrata nel Quaderno deve comparire una volta nei costi della campagna e una volta in ogni prospetto regionale pertinente, anche quando due cicli selezionati coprono la stessa operazione. I prospetti Piemonte SRA24 e Lombardia rispettano appezzamento, intervallo del ciclo e preferenza di stampa dei volumi. In assenza dei dati per un costo completo, la stima della sola acqua resta distinta dal totale. Ricaricando lo stesso piano CSV si conservano gli identificativi dei cicli e la prima importazione.

## Superfici effettive e nota aziendale DDT

L’operatore può dichiarare la superficie totale effettiva in metri quadrati sulle operazioni con appezzamenti e sulle concimazioni. Una concimazione con più prodotti costituisce un solo intervento. Nei PDF del Quaderno, Piemonte e Lombardia, il riepilogo opzionale distingue i passaggi lavorati dalla superficie di terreno interessato dagli interventi misurati. Le sovrapposizioni parziali indeterminate restano esplicite.

La nota predefinita appartiene al profilo aziendale, condiviso fra gli orti collegati. Una nuova partita ne riceve una copia modificabile prima dell’emissione. Negli orti con più aziende il compilatore sceglie il testo da utilizzare. La nota e la scelta di condivisione vengono salvate con il DDT.

## Annata agraria

Ogni orto sceglie fra anno solare e annate con inizio il 1 novembre, l’11 novembre o il 15 maggio. L’anno identificativo è quello di chiusura. I due estremi del periodo sono inclusivi. Il criterio si applica alle operazioni datate, ai costi, al periodo iniziale delle statistiche e degli export. Le date salvate e i progressivi DDT restano indipendenti dalla preferenza. La copia privata continua a comprendere tutte le campagne.

## Apporti NPK per ettaro

La preferenza di stampa per orto abilita gli apporti di N, P e K elementari in kg/ha per intervento e periodo. Il denominatore è la superficie effettiva. Ogni prodotto contribuisce alla massa e ciascun terreno entra una sola volta nel totale. Una sovrapposizione incerta rende indeterminato il totale per ettaro.

## Reflui liquidi con analisi sul secco

La base secca è dichiarata per singolo refluo liquido. I kg/ha derivano da massa distribuita, percentuale di sostanza secca, titolo elementare sul secco e superficie effettiva. Se manca la percentuale di sostanza secca gli apporti del refluo e i totali che lo comprendono sono indeterminati.

## Azoto da reflui per appezzamento

Controllo per appezzamento e campagna degli apporti documentati da reflui. La superficie effettiva unica è il denominatore. Quantità incomplete o ripartizioni ignote rendono indeterminato il totale per ettaro. Il subtotale documentato resta consultabile.

## Controlli documentali PAC

Controllo documentale SRA ed ecoschemi per ciclo, appezzamento e campagna dichiarata. Distinguere mancata dichiarazione ed esplicita assenza di adesione. Documenti associati per campo, campagna, codice, azione e periodo di validità. Operazioni circoscritte alla parte di ciclo compresa nella campagna.

## Fase fenologica BBCH negli interventi

La fase BBCH è un attributo facoltativo del singolo intervento su coltura. Valori interi 0–99, inclusi gli zeri iniziali nella visualizzazione. Per il JSON resta valido il campo numerico nullable esistente. Nessuna fase viene desunta retroattivamente per registrazioni prive del dato.

## Schede dei trattamenti fitosanitari

Le schede fitosanitarie riportano origine, data e identificativo. La prescrizione usa il prodotto e la dose del trattamento selezionato. La preparazione distingue quantità di prodotto calcolata, acqua in hL/ha, acqua totale in hL e miscela in L. Il PDF deve riprodurre le righe visualizzate, inclusi dati mancanti e zeri. Nel registro vale la revisione corrente.

### Dose proposta per gli agrofarmaci

La preferenza per orto è attiva per impostazione iniziale. Alla selezione di un agrofarmaco si propone la dose positiva del prodotto espressa in kg/ha o L/ha. Il cambio prodotto sostituisce la proposta. Con dato assente, zero storico, dose per litro o preferenza disattivata, dose e unità si compilano manualmente. Il valore confermato appartiene all’intervento anche se il catalogo cambia.

### Numerazione delle unità produttive

Il codice identificativo del ciclo è univoco per orto nelle nuove assegnazioni, anche tra campagne. In modalità automatica il progressivo UP-001, UP-002, … salta i codici occupati. In modalità personalizzata il codice è obbligatorio. Un codice fornito nel CSV viene conservato se disponibile. Le assegnazioni storiche restano identiche, comprese grafia e spazi. Eventuali collisioni preesistenti riservano il codice e impediscono ulteriori assegnazioni. I riferimenti PCG degli appezzamenti sono indipendenti.

### Tolleranza delle superfici grafiche

La soglia per orto, inizialmente al 10%, ammette valori dallo 0 al 100% con due decimali. Il controllo confronta l’area del poligono in centimetri del Visual Planner con la superficie registrata dell’appezzamento collegato direttamente alla zona. Lo scostamento assoluto si rapporta all’area registrata. L’uguaglianza è entro soglia. Mancanza del collegamento, poligono degenere o intrecciato e superficie di riferimento non valida danno un esito non verificabile.

### Soglia delle giacenze residue

Impostazione numerica non negativa per orto, inizialmente zero. Nei saldi correnti, nei settori e nella stampa del magazzino del Quaderno, i residui positivi fino alla soglia inclusa si considerano zero. Confronto per lotto nell’unità registrata, prima dei filtri e della formattazione. I saldi ignoti rimangono da contare. Movimentazioni, controlli delle scadenze e ricostruzioni alla data usano i dati esatti.

### Gestione magazzino per orto

La gestione è attiva per impostazione predefinita. La sospensione protegge inventari, movimenti e riconciliazioni anche da sessioni già aperte. Le letture restano disponibili. Trattamenti e concimazioni registrati durante la sospensione mantengono i dati agronomici senza consumi di magazzino. La riattivazione conserva lo stato delle categorie e ha effetto sui nuovi movimenti.

### Evidenziazione dei filtri di ricerca

La preferenza per orto evidenzia sullo schermo i controlli di filtro globali e delle sezioni. Si applica anche ai filtri ancora vuoti, per renderli riconoscibili prima della ricerca. Il valore predefinito è attivo. I criteri di selezione e ordinamento sono indipendenti dalla preferenza.

### Numerazione dei DDT nelle partite di produzione

La modalità automatica è predefinita per orto. In modalità manuale l’operatore indica un progressivo intero positivo disponibile per l’anno della data del DDT. Le due modalità condividono serie, vincolo di unicità e ricevuta idempotente. Il ritorno all’automatico assegna il massimo annuale più uno. La preferenza riguarda solo le nuove emissioni.

### Nota aziendale nella stampa dei DDT

La visibilità predefinita della nota sui nuovi DDT è configurabile per orto. La singola partita conserva il testo e il consenso alla condivisione all’emissione. La stampa per il destinatario usa esclusivamente testata e righe emesse. Una nota vuota o interna è esclusa.

### Volumi d’acqua nelle stampe

Usare la preferenza condivisa print_water, attiva per default, anche nei prospetti con sezioni personalizzate. Stampare i volumi nelle unità originarie. La preferenza riguarda la presentazione dei dati strutturati e mantiene visibili le operazioni, i prodotti e i dosaggi. Le note libere rimangono integrali.

### Somma delle superfici visualizzate in stampa

Il riepilogo dei registri delle operazioni usa gli stessi interventi del prospetto, compresi quelli rappresentati nelle sue sezioni dedicate. Ogni registrazione contribuisce una volta alla superficie lavorata. Il terreno interessato resta distinto dai passaggi. Nei PDF regionali si applicano periodo, appezzamento e selezione delle unità visibili dopo la ricerca. Nel prospetto catastale si sommano le particelle registrate visualizzate, a prescindere dal numero di assegnazioni.

### Dettaglio delle superfici parziali

La preferenza aziendale per il dettaglio delle superfici parziali è inizialmente disattivata. Mostra nei PDF la porzione e la fascia esclusa documentate. La superficie effettiva registrata alimenta i totali indipendentemente da questa preferenza.

### Intestazione della stampa SQNPI

La preferenza aziendale, inizialmente disattivata, sostituisce il titolo di ogni pagina SQNPI con «SRA01 - ACA 1 - produzione integrata». Il contenuto e i totali sono indipendenti dal titolo.

### Compatibilità delle preferenze

Le preferenze indipendenti modificate da due schede dello stesso orto si conservano dopo la ricarica. Il PDF applica congiuntamente le scelte di intestazione, superfici, acqua e apporti NPK. Le funzioni contestuali e le differenze rispetto allo screenshot di riferimento sono elencate nella matrice finale del REPORT.

### Criterio della dose minima per ettaro

La minima è un dato facoltativo del prodotto con unità propria (kg/ha o L/ha). Il criterio aziendale si applica alla selezione del prodotto e conserva la dose salvata quando si riapre il trattamento. In assenza della minima dose e unità restano vuote.

### Attivazione del controllo nitrati

La preferenza per orto è attiva per impostazione iniziale. La disattivazione sospende il calcolo dei nitrati. La riattivazione riprende il calcolo dalle registrazioni correnti, mantenendo i filtri di appezzamento e campagna applicabili.

### Attivazione indipendente dei controlli PAC

Le preferenze SRA ed ecoschemi sono indipendenti per orto, entrambe attive per impostazione iniziale. Il controllo valuta le sole famiglie abilitate. La riattivazione rilegge le adesioni, le operazioni e le evidenze dalla campagna selezionata.

### Base predefinita per i reflui liquidi

La preferenza per orto propone la base secca per una nuova riga identificata come refluo liquido. I titoli restano modificabili per intervento. Le stampe calcolano gli apporti usando la base e i dati salvati con ogni prodotto.

### Attivazione delle fasi BBCH

La preferenza per orto governa inserimento, rettifica e proposta del codice BBCH negli interventi. È inizialmente attiva. Le viste storiche, le stampe e gli export leggono i valori registrati indipendentemente da questa preferenza.

### Inserimento manuale della superficie

La preferenza per orto governa l’inserimento manuale della superficie effettiva. È inizialmente attiva. In alternativa è possibile confermare l’intera superficie delle unità produttive selezionate con area conosciuta. I calcoli storici e le preferenze di stampa sono indipendenti.
