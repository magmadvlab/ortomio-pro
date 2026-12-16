# Quaderno di campagna

**16 dicembre 2026 · Verifica delle [PR #200](https://github.com/magmadvlab/ortomio-pro/pull/200) e [#201](https://github.com/magmadvlab/ortomio-pro/pull/201)**

Le due anomalie sono state corrette. Le **342 verifiche locali** hanno dato l’esito atteso. Tenere entrambe le PR in bozza fino alle verifiche operative della seconda pagina.

### Invio interrotto e riapertura del modulo · #200

Il collegamento a un nuovo trattamento apriva il modulo sopra un invio precedente e ne sospendeva il recupero. Ora controlla prima la coda dell’account e dell’orto. L’operatore può verificare la ricevuta, riprovare l’invio o iniziare un trattamento diverso.

Il test ha chiuso Chrome senza rete, simulato una sessione scaduta e aperto un altro account. La pagina del secondo account non ha mostrato né inviato il lavoro del primo. Al rientro la risposta è stata interrotta dopo la scrittura sul server. Dopo un ulteriore riavvio sono risultati **un piano, una registrazione e un solo scarico**. Il saldo del lotto di prova è passato da 1 a 0,998 L.

### Fila e campo discordanti · #201

Quando una fila risultava in due campi diversi, il filtro nascondeva l’avviso. Ora **Da confrontare** resta visibile nel riepilogo e nei due campi interessati. I collegamenti aprono la raccolta e il trattamento. Con file diverse nello stesso campo la posizione comune resta incerta.

In Chrome il caso discordante è stato simulato nella risposta di lettura. I test hanno verificato anche un campo estraneo, più particelle, date limite, annullamenti e orti diversi.

### Risultati locali

| Prova | Esito |
| --- | --- |
| Matrice | 100 casi mirati, 90 controlli su sei aziende sintetiche e 152 regressioni. 342 su 342, con identificativi e attese confrontati con la matrice iniziale. |
| Rilascio | 884 su 884 sulla #200 e 891 su 891 sul ramo combinato, inclusi sette test specifici R1–R4. I conteggi si sovrappongono. |
| Esportazioni | Sei PDF confrontati con le impronte e i riferimenti di prova. Controllati anche JSON, CSV e PDF dei movimenti parziali e confermati. |
| Database | 20 prove SQL con annullamento delle modifiche. Ripetuti anche i blocchi per conservazione e sospensione della cancellazione. |

---

## Backup e prove ancora aperte

**Controllo eseguito prima delle correzioni** · Il progetto Supabase ha restituito un elenco di backup nullo, nessun dettaglio di copia fisica e ripristino puntuale disattivato. WAL-G risulta attivo. I dati restituiti non permettono di certificare la disponibilità di una copia recente e completa.

Le copie reperite negli archivi accessibili sono storiche o incomplete rispetto a registro, revisioni e documenti. Nessun dato di produzione è stato modificato.

### Che cosa è stato possibile verificare

Per il ripristino già effettuato su un’istanza locale separata sono state ricontrollate le impronte delle due esportazioni di prova, la corrispondenza delle 287 tabelle pubbliche e le impronte di 18 originali. Un ulteriore riferimento sintetico era privo di file già alla fonte.

Tre prove SQL iniziali richiedevano una base di prova diversa. C’erano due cicli aggiuntivi e una rotazione già registrata, mentre mancava la raccolta storica senza quantità. Le tre prove sono state ripetute con i presupposti previsti, conservando le asserzioni e annullando ogni modifica locale.

### Prima della pubblicazione

| Priorità | Verifica da chiudere |
| --- | --- |
| Backup | Identificare data, copertura e disponibilità di una copia reale. Ripristinare in isolamento dati e archivi privati. Confrontare storico, allegati e impronte. |
| P0 · T11a | Ripetere su due telefoni fisici con spazio esaurito e perdita della risposta. Chrome ha superato la prova con due profili e una quota del sito limitata a 1 byte. |
| P1 · T12b | Ottenere conferma del committente sulla versione ricevuta e sulla firma. In locale due account hanno verificato le copie, la revoca e la riservatezza degli originali. |
| P1 · T14d | Verificare regole effettive di conservazione e cancellazione, comprese le copie. In locale archivio ZIP e due originali sono rimasti integri dopo l’archiviazione. |
| Pubblicazione | Provare in anteprima le migrazioni della #200 seguite da quella della #201 e far convalidare i casi agronomici. |

> **Ambito** · Prove tecniche con dati sintetici su Chrome, Next.js e Supabase locali. La verifica non certifica la conformità normativa. Base della #200 aggiornata ad a7967c3b, integrazione nella #201 su 16087a6b. Dettaglio nella matrice finale delle 342 prove.
