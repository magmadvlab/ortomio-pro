# Ricostruzione locale di OrtoMio Pro

Collaudo dell’11 dicembre 2026 su PostgreSQL 17 e Supabase locale, a partire da `dc237e0e` (PR #189). Le prove usano il solo schema degli archivi locali e aziende fittizie. Il registro migrazioni viene ripristinato dal backup precedente alla #188 nel collaudo degli aggiornamenti.

## Aggiornamento di un database esistente

La directory ordinaria `supabase/migrations` contiene 131 versioni fino a `20261211130000`. Il confronto con le 130 versioni archiviate prima della #188 propone esattamente quella migrazione. L’applicazione sul clone riesce. Il secondo dry-run restituisce `upToDate: true`, con zero SQL pendenti. Nessuna riscrittura manuale del registro.

I 79 file locali assenti da quel registro sono conservati integralmente in `supabase/migrations_archive/2026-12-11`, con SHA-256, esito ed effetti osservati per ciascuno. Sullo schema finale con i permessi ricostruiti, 30 falliscono, 23 modificano il catalogo e 26 terminano senza variazioni rilevate. Ogni prova è indipendente e termina con rollback. Una prova su uno schema senza aziende non misura l’effetto di un backfill sui dati reali. Funzioni o correzioni ancora desiderate in quegli script richiedono una migrazione successiva mirata. [Inventario delle 79 prove](./2026-12-11-migrazioni-storiche.csv)

`npm run audit:migrations` controlla il checkpoint archiviato. Per ripetere la matrice su una nuova installazione locale, prima di creare account, usare `python3 scripts/audit/test-historical-migrations.py NOME_PROGETTO > confronto.csv` e confrontarla con l’inventario.

## Installazione da zero

Il solo replay dei file storici si fermava su `individual_plants`. Il catalogo consolidato la definisce come vista di `garden_plants`. Anche il replay delle sole versioni registrate si fermava sulla dipendenza `ai_suggestions`. Per una nuova installazione usare il checkpoint privato dello schema e applicare le migrazioni successive. Occorrono Docker, Supabase CLI, Python 3.9 o successivo e il file `20261211124000_platform_baseline.sql` custodito con gli artefatti di ripristino.

```bash
python3 scripts/prepare-fresh-supabase.py "$BASELINE_SQL" "$NUOVO_WORKDIR" --project-id ortomio-nuovo
supabase start --workdir "$NUOVO_WORKDIR"
```

La directory di destinazione deve essere nuova, esterna al checkout e con directory padre esistente. `--config` permette di scegliere le porte quando sono in esecuzione altri stack. Usare il workdir generato per il ciclo di sviluppo locale. Un reset cancella i dati del relativo progetto locale.

Il preparatore abilita Storage nel workdir locale e verifica SHA-256 `74bdd73953927725e0ab5425f4fea0b5eb844cee94037fdd2e95fe378c955305`. Il file contiene definizioni SQL, gli hook di creazione account e la configurazione del bucket privato del Quaderno. Il catalogo colture proviene dal seed versionato. La prova da zero ha creato 19 archetipi e 16 profili con zero utenti e zero aziende prima delle fixture. Il checkout pubblico richiede l’artefatto privato per questa procedura.

Sono riusciti sia l’avvio da zero sia `supabase db reset --local` su due installazioni dedicate. Il confronto normalizzato del dump di `public` e `private` tra installazione da zero e aggiornamento dal checkpoint restituisce le stesse 4.004 definizioni, compresi proprietari e ACL.

## Collaudo e recupero

- Il backup conserva proprietari e ACL. Il ripristino verifica il checksum dell’archivio selezionato, richiede un database nuovo da `template0` e applica il dump in una sola transazione. Occorrono i ruoli e le estensioni della stessa piattaforma Supabase. Il test ha rifiutato sia un archivio alterato sia un secondo ripristino sul database già popolato.
- Nel ripristino integrale dei dati sintetici coincidono schema, proprietari, permessi, conteggi e impronte delle righe su 305 tabelle di `public`, `private`, `auth`, `storage` e `supabase_migrations`. I due titolari continuano a vedere soltanto la propria azienda. Il dump PostgreSQL copre i metadati Storage. I file binari richiedono il backup del relativo object storage. In una prova separata il PDF sintetico del registro è stato trasferito nel bucket privato di una seconda istanza. Coincidono percorso e SHA-256 e la lettura anonima viene rifiutata.
- Gli script SQL P1, P3, contratti applicativi di novembre e recupero notifiche passano sulla nuova installazione. La fixture P3 valorizza la coltura obbligatoria e chiude le modifiche con rollback. Le otto sonde PostgREST dello schema commerciale passano in locale.
- Il collaudo di Nutrizione registra un impianto a pozzo sullo schema ricostruito. L’analisi individua la sorgente per l’azienda proprietaria, esclude l’impianto inattivo e non lo espone all’altra azienda. Sul vecchio schema una misura associata a una zona del giardino non è attribuita automaticamente alla zona irrigua. Il test dedicato usa `tsx scripts/test-nutrition-irrigation-schema.ts` dopo le fixture del Quaderno.

La build Next.js completa il controllo TypeScript e la generazione delle 186 pagine. La suite di rilascio passa con 759 test. ESLint riporta zero errori e 635 avvisi. Passano il controllo documentale e la sincronizzazione dei 47 capitoli del manuale. Nel browser passano gli export PDF, CSV, JSON, ZIP e SRA01, il DDT con residuo di 7 kg su 12 dopo la spedizione di 5 kg, il reinvio senza duplicati e le prove di catasto, recupero, permessi, allegati e landing. La prima apertura subito dopo il reset ha restituito un 401 sulla lettura degli orti. In una nuova sessione entrambi i percorsi completi sono passati.

## Rollback

Le modifiche alla directory delle migrazioni spostano file già assenti dal registro di riferimento. Il ripristino del commit precedente riporta i percorsi originali. Se si ripristina quel checkout, mantenere sospeso qualsiasi push globale che proponga i 79 file. Per ripetere il collaudo creare un nuovo workdir e un nuovo database isolato. Conservare il progetto iniziale fino alla verifica di conteggi, impronte, accessi e documenti. Il rilascio del frontend può essere annullato indipendentemente da questo archivio.

Questo verbale verifica la ricostruzione e l’aggiornamento del database e i flussi indicati. Un disastro reale richiede anche il recupero dei file degli utenti e delle configurazioni dei provider esterni. Nessun accesso al database di produzione durante l’intervento.
