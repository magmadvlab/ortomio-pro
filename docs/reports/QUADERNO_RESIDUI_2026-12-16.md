# Verifiche residue del Quaderno

**16 dicembre 2026 · [PR #200](https://github.com/magmadvlab/ortomio-pro/pull/200) · revisione su 07dd3dd9**

Restano **33 prove superate in locale e 3 parziali**. Le prove aggiuntive hanno fatto emergere un difetto nella condivisione e un avviso poco chiaro sullo spazio disponibile. Entrambi sono stati corretti e ricontrollati. Il rilascio resta sospeso.

### T11a · P0 · Cosa succede se il telefono esaurisce lo spazio

Con Chrome e due profili isolati sullo stesso Mac, il primo con finestra mobile, ho abbassato la quota di archiviazione del sito a 1 byte dopo il primo salvataggio. I dati già presenti occupavano 75.504 byte. La prova non ha riempito il disco del computer.

- **Durante il blocco** il modulo ha mantenuto a schermo le modifiche, lasciando intatta la bozza precedente e senza registrare interventi. L’avviso ora indica di verificare lo spazio disponibile.
- **Dopo il ripristino** ho salvato di nuovo, chiuso la scheda senza rete e riaperto la pagina di recupero. Alla riconnessione il secondo profilo ha ritrovato il trattamento aggiornato. Un solo intervento, saldo finale di 0,998 L da 1 L.
- **Riavvio e risposta persa** · Su base 2603bbf3 il collegamento diretto copriva la coda con un modulo vuoto. Ora mostra gli invii pendenti. Nel [test Chrome](../../scripts/test-notebook-pending-launch.mjs) la coda sopravvive alla sessione scaduta, resta invisibile nella pagina di un altro account e si riconcilia al rientro dopo una risposta interrotta a scrittura confermata. Un piano, una ricevuta, un solo scarico.
- **Limite** · Due profili non riproducono il comportamento di due telefoni. Ripetere su dispositivi fisici con spazio limitato, sessione scaduta, arresto dell’app e perdita della risposta. Confrontare ID del piano, ricevuta, riga di registro e movimento di magazzino. Conservare modello, sistema, browser e video senza dati personali.

### T12b · P1 · Dal terzista al destinatario

La prima prova ha mostrato che il secondo link aperto nella stessa scheda conservava il riferimento del primo. Dopo la correzione, il cambio di link aggiorna il modulo e un link incompleto nasconde i pulsanti e cancella il riferimento precedente.

Due account sintetici hanno simulato il terzista e il committente. Per ciascuna delle due modalità sono stati scaricati JSON e PDF con una sola riga attesa e verificati i file contro le impronte del server. La revoca ha impedito altri download. Gli originali sono rimasti privati.

> **Da completare** · Il link è utilizzabile da chi lo possiede. La ricevuta del test è simulata. Occorre la conferma del committente sulla versione ricevuta e la verifica del modulo o della controfirma. Nessun invio a persone reali.

---

## T14d · Conservazione e cancellazione

**Priorità P1 · Esito parziale** · Le verifiche hanno usato tre account di prova separati, così il blocco attivo su un registro recente non può nascondere la perdita di un documento più vecchio.

| Caso | Esito osservato |
| --- | --- |
| Registro entro il minimo | La chiusura dell’account viene bloccata. Per il 2026 la funzione del database restituisce il 31 dicembre 2029 compreso. |
| Minimo decorso | Dal 1° gennaio 2030 la soglia del 2026 è superata. Per un account con soli dati oltre soglia il database richiede un riesame e conserva i dati. |
| Solo allegato | Anche con la sola fattura di prova la chiusura è bloccata in attesa di riesame. La cancellazione diretta da parte dell’utente non rimuove il documento. |
| Copia e originali | Confrontati indice dello ZIP, impronte dei file e due PDF originali scaricati separatamente prima e dopo l’archiviazione. I documenti rimangono leggibili dal titolare e inaccessibili all’altro account. |

Le date fisse sono state verificate sulla funzione di calcolo. Le chiusure sono state simulate con record di età diversa, in una transazione annullata. Lo ZIP contiene l’indice dei documenti. Gli originali devono essere conservati separatamente.

### Cosa serve prima di autorizzare una cancellazione

Per registro, fatture, moduli, allegati e backup indicare separatamente responsabile, finalità, termine, eventuali contestazioni e prossima revisione. Documentare la decisione e verificare la scadenza delle copie anche dopo un ripristino. La politica aziendale e il ciclo dei backup di produzione non sono stati verificati. Nessun dato di produzione è stato modificato.

### Come ripetere le prove

Usare la base locale notebook_browser, due account di prova e Chrome. Eseguire i due script test-notebook-quota.mjs e test-notebook-recipient.mjs nella cartella scripts. Eseguire notebook_retention_review.sql in supabase/tests sul database isolato. Le prove browser creano dati sintetici. La build Next.js e gli 884 test automatici sono passati.

**Riferimenti per il riesame** · [Art. 16 del D.Lgs. 150/2012](https://www.gazzettaufficiale.it/atto/serie_generale/caricaArticolo?art.versione=1&art.idGruppo=0&art.flagTipoArticolo=0&art.codiceRedazionale=012G0171&art.idArticolo=16&art.idSottoArticolo=1&art.idSottoArticolo1=10&art.dataPubblicazioneGazzetta=2012-08-30&art.progressivo=0), [regolamento di esecuzione (UE) 2023/564](https://eur-lex.europa.eu/legal-content/IT/TXT/PDF/?uri=CELEX%3A02023R0564-20251123) e [artt. 5 e 17 del GDPR](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX%3A32016R0679). Il risultato descrive controlli tecnici e non certifica la conformità aziendale.

### Riscontro sui backup prima delle ultime correzioni

Il 16 dicembre l’elenco del progetto Supabase ha restituito un campo backup nullo, nessun dettaglio di copia fisica e ripristino puntuale disattivato. La presenza di WAL-G attivo da sola non dimostra che una copia sia recuperabile. Tra le copie accessibili non è emerso un archivio recente completo di registro, storico e originali di produzione. Prima del rilascio verificare disponibilità e data della copia, ripristinarla in isolamento e controllare anche i file privati.

La verifica locale ha riconfermato le impronte delle due esportazioni di prova, i riscontri su 287 tabelle pubbliche e le impronte di 18 originali recuperati. Il diciannovesimo riferimento sintetico era privo di file già all’origine. Nessun ripristino in produzione.
