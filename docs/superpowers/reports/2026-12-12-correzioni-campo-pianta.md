# Verbale locale del 12 dicembre 2026

[Specifica](../specs/2026-12-12-correzioni-campo-pianta.md) · [Piano](../plans/2026-12-12-correzioni-campo-pianta.md)

Prima verifica intermedia, ramo codex/elaborazioni-irrigazioni. Dati sintetici e Supabase locale. Nessuna applicazione remota della migrazione 20261212100000.

| Prova | Risultato osservato |
|---|---|
| scripts/audit-field-to-plant.mjs | Su due file 100 L restano 100 anche con durata, prima diventavano 200 oppure 4. I 10 kg prima raddoppiati restano 10. |
| Test mirati di persistenza e operazioni | 25 superati. Tre piante con un ID ripetuto ricevono in totale 100 L oppure 300 L secondo la modalità. |
| scripts/test-field-to-plant-local.mjs con tsx | Due invii concorrenti, nuova sessione, totale 100 L. Secondo utente escluso. Concime 10 kg al 5% di N, 0,5 kg N e P indeterminato. |
| Rettifica tramite revise_notebook_treatment | La scrittura diretta è stata respinta. Con la procedura autorizzata, da 2 a 4 L/ha su 5000 m², le quote precedenti sono escluse fino alla nuova sincronizzazione esplicita. Poi totale da 1 a 2 L con ID invariati. Annullamento verificato alla rilettura. |
| __tests__/precision-hub/fieldToPlant.sql con psql ON_ERROR_STOP | Prima si perdeva la fila storica. Dopo la migrazione 4 interventi restano sulla fila originale per pomodoro, melo, olivo e vite. Verifiche di isolamento e rollback della prova superati. |
| npm run test:release | 796 superati, 0 falliti, 0 saltati. I test mirati sovrapposti non vanno sommati. |
| TypeScript e build | Corrette le tipizzazioni della revisione e del volume vettore. tsc --noEmit --incremental false superato. Build Next completata, 187 pagine. La modifica della durata predefinita durante la build è coperta dalla successiva suite di rilascio. |

## Verbale finale P0–P7 · 12 dicembre 2026

Esito positivo su ambiente isolato. Eseguire nell’ordine le migrazioni locali 20261212100000 e 20261212110000 sui prerequisiti del Quaderno. Il secondo script crea save_plant_shares con i permessi dell’utente. Il blocco dell’originale serializza gli invii e la scrittura è atomica per singolo originale. Una rettifica del registro e il successivo ricalcolo sono due azioni separate. Se il secondo fallisce, l’originale resta valido, le vecchie quote non concorrono al saldo e il Quaderno permette di riprovare.

| Fase | Risultato finale |
|---|---|
| P0–P1 | Cinque piante dichiarate e quattro disponibili sospendono la scrittura. Quattro confermate ricevono 20 L ciascuna. L’indicatore delle previsioni restituisce 80 L e una sola esecuzione. Il reinvio dopo sostituzione sul filare conserva gli ID e le quantità iniziali. |
| P2–P3 | Per pomodoro, Fuji, Leccino e Sangiovese, 1 kg di fertilizzante, 0,05 kg N e 0,25 L di trattamento per pianta. Nel test del pianificatore con archivio simulato, due prodotti su due piante danno rispettivamente 0,5 kg e 0,42 L a testa. La miscela è 420 L e l’acqua 410 L. Ripetere il secondo prodotto lascia quattro quote. |
| P4–P5 | Due lavorazioni individuali nello stesso giorno più un reinvio restano due per ciascuna pianta. Storico SQL invariato dopo spostamento. Il componente React in Chromium distingue stime e registrazioni, segnala dati incompleti, esclude padre e duplicati e filtra l’annata attraverso Capodanno. |
| P6 | Dal pianificatore al Quaderno, la rettifica nel browser da 1,25 a 1,5 kg/ha su 4000 m² porta la quota da 0,5 a 0,6 kg. Confermati ID, revisione, PDF e JSON. Il ricalcolo manuale conserva l’ID. Il costo compare una volta e varia di 1,80 € con i parametri standard. La stima economica usa i coefficienti esistenti, senza validazione dei prezzi reali. Lo scarico iniziale lascia 9,5 kg su 10. La rettifica non genera un altro movimento né rettifica fisicamente il magazzino. Foto private, confronto, ZIP, integrità e analisi con fornitore simulato superati. |
| P7 | Due account sintetici, nuova sessione, revoca nella sessione attiva e ripristino, accesso incrociato negato. Un destinatario inesistente annulla anche la quota valida della stessa transazione. Verificati semina e raccolta a cavallo di Capodanno, DDT annuali, esportazioni regionali e standard, ZIP, costi e statistiche. Importazione doppia con cicli 0 → 2 → 2. Raccolta 12 kg, DDT 5 kg, residuo 7 kg dopo il reinvio. |

### Riproduzione

- Sullo stack di prova con i due utenti sintetici, eseguire con tsx scripts/test-field-to-plant-local.mjs e con psql ON_ERROR_STOP il file __tests__/precision-hub/fieldToPlant.sql. Il primo crea dati sintetici con ID casuali, il secondo termina con rollback. Le segnalazioni di censimento e cambio dei destinatari sono attese nei test negativi.
- Con app compilata su 127.0.0.1 porta 54830 e Supabase locale porta 54541, eseguire con Node gli script test-notebook-treatment-sheets.mjs, test-notebook-campaign.mjs, test-notebook-operation-flows.mjs, test-private-photos.mjs e test-plant-balance-browser.mjs nella cartella scripts. Tutti superati. Nel primo test il selettore del motivo inizialmente ambiguo è stato circoscritto al modulo di rettifica.
- npm run test:release ha superato 797 test con zero errori e zero esclusioni. Build Next completata con 187 pagine. Controllo TypeScript superato. I test delle quattro colture esercitano i servizi e Supabase. Il test della scheda monta il componente reale con dati sintetici. Le prove non costituiscono una verifica del database remoto o di un fornitore AI esterno.

## Ripristino locale

Per annullare solo il secondo blocco, tornare ad a1d70274 su copia isolata e rimuovere dalla copia la funzione public.save_plant_shares(uuid,text,uuid,jsonb) dopo aver fermato i client aggiornati. Per il ripristino integrale fermare la sincronizzazione e salvare una copia del database di prova. Ripristinare il codice 587f95c6 su una copia isolata con lo schema precedente. Conservare separatamente i nuovi riferimenti di filare e le quote. Confrontare ID, quantità e versioni per azienda e padre prima di riattivare le scritture. Evitare di rilanciare in massa il vecchio algoritmo. Nessuna riscrittura dello storico in questo intervento.
