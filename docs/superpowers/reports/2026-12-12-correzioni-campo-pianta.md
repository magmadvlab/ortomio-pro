# Verbale locale del 12 dicembre 2026

[Specifica](../specs/2026-12-12-correzioni-campo-pianta.md) · [Piano](../plans/2026-12-12-correzioni-campo-pianta.md)

Stato parziale, ramo codex/elaborazioni-irrigazioni. Dati sintetici e Supabase locale. Nessuna applicazione remota della migrazione 20261212100000.

| Prova | Risultato osservato |
|---|---|
| scripts/audit-field-to-plant.mjs | Su due file 100 L restano 100 anche con durata, prima diventavano 200 oppure 4. I 10 kg prima raddoppiati restano 10. |
| Test mirati di persistenza e operazioni | 25 superati. Tre piante con un ID ripetuto ricevono in totale 100 L oppure 300 L secondo la modalità. |
| scripts/test-field-to-plant-local.mjs con tsx | Due invii concorrenti, nuova sessione, totale 100 L. Secondo utente escluso. Concime 10 kg al 5% di N, 0,5 kg N e P indeterminato. |
| Rettifica tramite revise_notebook_treatment | La scrittura diretta è stata respinta. Con la procedura autorizzata, da 2 a 4 L/ha su 5000 m², le quote precedenti sono escluse fino alla nuova sincronizzazione esplicita. Poi totale da 1 a 2 L con ID invariati. Annullamento verificato alla rilettura. |
| __tests__/precision-hub/fieldToPlant.sql con psql ON_ERROR_STOP | Prima si perdeva la fila storica. Dopo la migrazione 4 interventi restano sulla fila originale per pomodoro, melo, olivo e vite. Verifiche di isolamento e rollback della prova superati. |
| npm run test:release | 796 superati, 0 falliti, 0 saltati. I test mirati sovrapposti non vanno sommati. |
| TypeScript e build | Corrette le tipizzazioni della revisione e del volume vettore. tsc --noEmit --incremental false superato. Build Next completata, 187 pagine. La modifica della durata predefinita durante la build è coperta dalla successiva suite di rilascio. |

## Rischi e prossime prove

Prima di una promozione, collaudare in browser la campagna a cavallo d’anno e la revoca di accesso nella stessa sessione. Confrontare ID e quantità con stampe, export, costi, magazzino, foto e dati riutilizzati dall’AI. Provare più prodotti dal pianificatore. Verificare che un cambio di composizione del filare tra due invii conservi i destinatari storici prima di abilitare riconciliazioni automatiche. Il test di trasferimento SQL non dimostra la propagazione automatica su alberi e viti delle anagrafiche specializzate. Le prove sulle rettifiche non dimostrano un ricalcolo automatico dalla schermata del Quaderno.

## Ripristino locale

Fermare la sincronizzazione e salvare una copia del database di prova. Ripristinare il codice 587f95c6 su una copia isolata con lo schema precedente. Conservare separatamente i nuovi riferimenti di filare e le quote. Confrontare ID, quantità e versioni per azienda e padre prima di riattivare le scritture. Evitare di rilanciare in massa il vecchio algoritmo. Nessuna riscrittura dello storico in questo intervento.
