# Archivio fotografico · verbale locale del 12 dicembre 2026

[Specifica](../specs/2026-12-12-archivio-fotografico.md) · [Piano](../plans/2026-12-12-archivio-fotografico.md)

## Cosa cambia

Salute e diario usano JPEG ottimizzati. Le fotografie di campo caricate dal Piano conservano i byte del JPEG o PNG fornito. Il fascicolo legge i documenti da notebook-private tramite il controllo del proprietario. Ogni oggetto nuovo ha un percorso derivato dall’orto e dallo SHA-256. La registrazione avviene solo dopo rilettura e riscontro dell’impronta. Un operatore non deve rimuovere un oggetto dopo una risposta persa. Verificare sempre i riferimenti e ripetere il caricamento identico prima di riconciliare oggetti privi di documento.

Il diario conserva l’analisi per pianta. Salute conserva il primo rapporto visivo del documento. Le ipotesi sono da verificare. Il test intercetta il provider senza inviare immagini fuori dall’ambiente locale. La verifica riguarda trasporto e gestione degli esiti, non l’accuratezza agronomica.

## Collaudo

- Ripristino dello schema sintetico precedente alla PR e applicazione delle 21 migrazioni più la nuova 20261212090000 in transazioni separate. Superati i 10 test SQL notebook per schema completo.
- Il collaudo ha rilevato un permesso UPDATE mancante, due vincoli univoci concorrenti e una risposta intermittente di Storage. Correzioni limitate al campo photo_report, verifica congiunta di percorso e impronta e rilettura con tentativi limitati.
- Ripristino di un dump PostgreSQL in un secondo database locale e confronto di percorsi, URL, date, hash e rapporti. Ripristino finale separato di 27 oggetti in un nuovo bucket privato, con confronto SHA-256 tramite scripts/test-private-photo-restore.mjs.
- Build Next.js completata. Suite test:release con 785 superati, nessun errore o test saltato. Lint mirato con quattro avvisi sui tag immagine e zero errori.
- Tre esecuzioni consecutive di scripts/test-private-photos.mjs su build finale. Sei invii simultanei per prova, un documento e una osservazione per pianta. Verificati anche isolamento tra due proprietari, JPEG troncato, ripetizione conversione storica, cambio campagna, provider simulato indisponibile, riuso del rapporto senza secondo invio, anteprima 480 px, confronto e ZIP con originale PNG e indice.
- Manuale sincronizzato, capitoli 39 e 47. Nessun accesso alla produzione.

## Limiti e ripristino

La conversione delle fotografie storiche JPEG/PNG è esplicita, una foto per volta. Nessuna conversione massiva, GPS automatico o sostituzione delle prove Agrifoto. Il conteggio spazio è riferito ai documenti misurabili nella vista filtrata. Lo ZIP fotografico è separato dalla copia generale con limite di 4 MB e contiene fino a dieci immagini. Non sostituisce un backup.

Sospendere gli inserimenti. Salvare dump e oggetti separatamente. Prima di tornare a un client precedente verificare in isolamento i link privati nel diario. Se il vecchio client richiede Base64, ricostruire il valore dai byte verificati con SHA-256 per i soli riferimenti coinvolti, mantenendo identificativi e analisi. Conservare file, colonne e nuove registrazioni. Non ripristinare un dump sopra scritture più recenti.
