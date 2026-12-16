# Copia giornaliera di OrtoMio su macOS

L’agente locale usa la sessione Supabase del proprietario, PostgreSQL 18, Python 3 e GnuPG. Il Mac deve avere una sessione utente attiva, accesso alla rete e il volume di destinazione disponibile. Il servizio non dipende dal ramo Git attivo. Le PR da sole non installano l’agente.

## Installazione e operatività

Controllare il riferimento del progetto, l’UUID del volume e i percorsi degli eseguibili prima di eseguire una sola volta il comando seguente con valori espliciti. L’installazione rifiuta di sovrascrivere una chiave o un agente esistente.

```sh
python3 -I -B scripts/backup/install_macos.py "$PROJECT_REF" "$VOLUME" "$VOLUME_UUID" "$DEST" "$TEMP"
launchctl print "gui/$(id -u)/it.ortomio.periodic-backup"
```

La prima esecuzione parte al caricamento. La scadenza giornaliera è alle 03.15 locali. Un controllo ogni ora recupera le esecuzioni mancate. L’agente usa un blocco esclusivo e verifica volume e percorso prima di scrivere. Se il disco manca, lascia i dati sul server e riprova al controllo successivo. Non cancella le copie precedenti. Verificare periodicamente lo spazio e la data dell’ultima copia.

La configurazione e gli esiti sono in `~/Library/Application Support/OrtoMio/Periodic`. Leggere `last-success.json` e, in caso di errore, `last-error.txt`. Con una sessione Supabase scaduta, autenticarsi di nuovo tramite la CLI. Per riprovare usare `launchctl kickstart "gui/$(id -u)/it.ortomio.periodic-backup"`. Per sospendere il servizio usare `launchctl bootout "gui/$(id -u)/it.ortomio.periodic-backup"`. Non eliminare la chiave. Le modifiche allo script nel repository vanno riportate nella copia protetta previa verifica, conservando configurazione e chiave.

## Contenuto e verifica

Il processo legge gli schemi public, private, auth, storage e supabase_migrations. Confronta l’inventario degli oggetti prima e dopo l’esportazione. In presenza di oggetti utilizza la chiave di servizio del progetto in memoria per leggerli via HTTPS. La chiave della copia è distinta dalle credenziali Supabase. Ogni file viene cifrato con AES-256 e riletto. La cartella definitiva compare solo dopo i controlli. La memoria necessaria dipende dalle dimensioni del dump e del file più grande.

Conservare una copia protetta della chiave `archive.key` separata dal disco dei backup. La sua perdita rende il contenuto irrecuperabile. Il file `manifest.json` contiene le impronte SHA-256 dei file cifrati. Conservare anche una copia indipendente delle impronte. Non pubblicare mai gli archivi o le chiavi.

Per ogni prova di ripristino usare una macchina isolata, senza integrazioni attive. Verificare le impronte, decifrare con GnuPG e controllare il dump con pg_restore. Usare PostgreSQL compatibile con i ruoli e le estensioni della sorgente. Verificare conteggi, impronte, sequenze e permessi prima di usare la copia. I segreti di piattaforma e le definizioni dei ruoli globali sono esclusi. L’indice cifrato `objects.json.gpg` contiene per ogni oggetto contenitore, nome, versione, dimensione e ultima modifica. L’indice zero corrisponde a `object-00000000.gpg`. Ripristinare gli oggetti in uno spazio di prova con i percorsi originali, poi verificare le impronte degli allegati. La verifica automatica di leggibilità non sostituisce questa prova.

## Collaudo

```sh
python3 -B scripts/backup/test_periodic.py
```

Controllare anche la mancata duplicazione dopo un secondo avvio e il rifiuto di un archivio alterato. Per la produzione verificare sempre il file di esito locale. L’agente non invia notifiche esterne.
