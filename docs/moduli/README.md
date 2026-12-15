# Piano master · completamento di 11 moduli

[Masterdoc](../../MASTERDOC.md) · [Manuale tecnico per funzione](FUNZIONI.md) · [Verbali di collaudo](../COLLAUDO-MODULI.md)

Perimetro iniziale del 12 dicembre 2026, PR #193. Ogni riga apre una specifica con risultati osservati, criteri di accettazione e riferimenti tecnici. I conteggi misurano attività documentate di peso diverso. Il completamento del modulo richiede anche il collaudo finale.

<!-- progress -->
Casi funzionali documentati come superati **47/57** · Casi funzionali aperti **10** · Moduli con collaudo finale completato **0/11**

| Modulo | Attività concluse | Prima verifica aperta |
|---|---:|---|
| [01 Lavorazioni](01-mechanical.md) | 6/8 | 01.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione. |
| [02 Diario operativo](02-diary.md) | 5/7 | 02.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione. |
| [03 Irrigazione](03-irrigation.md) | 4/7 | 03.5 Sul banco della scheda 11 scollegare il sensore e simulare un errore valvola, verificare che il sistema non dichiari una misura o un successo inesistenti. |
| [04 Nutrizione e trattamenti](04-nutrition.md) | 12/14 | 04.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione. |
| [05 Export](05-export.md) | 5/7 | 05.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione. |
| [06 Certificazioni](06-certifications.md) | 4/6 | 06.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione. |
| [07 Planner AI](07-planner.md) | 4/6 | 07.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione. |
| [08 Configurazione satellite](08-satellite-config.md) | 2/6 | 08.3 Eseguire prova amministrativa con configurazione di collaudo valida, assente e revocata, distinguendo gli esiti. |
| [09 NDVI satellitare](09-ndvi.md) | 1/6 | 09.2 Dopo la prova 08 acquisire una scena Sentinel con poligono e data noti, confrontare campione e indice con la stessa scena di riferimento. |
| [10 Prescription Maps](10-prescription-maps.md) | 3/6 | 10.4 Riaprire il file geografico e confrontare coordinate, unità e quantità, ripetere con la scena validata in 09. |
| [11 Smart Hub](11-smart.md) | 1/6 | 11.2 Associare un dispositivo fisico di prova isolato, confrontare identificativo, orario, valore e unità con il banco. |
<!-- end -->

## Come riprendere il lavoro · 14 dicembre 2026

Il primo conteggio considera i casi numerati delle undici schede. La tabella comprende anche le due verifiche finali di ogni modulo. V riguarda la preview e R la chiusura nella versione distribuita. Le prove locali già documentate conservano il loro esito quando manca una verifica esterna.

Prima di riaprire un caso consulta il [riepilogo delle evidenze](../COLLAUDO-MODULI.md#consolidamento) e la scheda collegata. Riparti dai casi aperti. Se una modifica interessa un caso già superato, ripeti la prova interessata e aggiungi ambiente, versione ed esito. Lo stato interno dei moduli resta indipendente dalle etichette mostrate nell’app.

## Ordine di lavoro

1. **Registri aziendali** — Chiudere 01 e 02 nello stesso terreno. Confrontare i dati di 03 e 04 con i registri e i file di 05. Riprendere la prova fisica di 03 quando è disponibile il banco di 11.
2. **Documenti e pianificazione** — Completare 06 e 07. Verificare che un documento o un’attività siano recuperabili in una nuova sessione.
3. **Servizi esterni** — Validare 08 prima di 09. Iniziare 10 con geometrie note e ripetere con la scena di 09. Usare solo dispositivi di prova per 11. Se manca un prerequisito registrarlo nella scheda e proseguire con le prove indipendenti.

## Preparazione preview · 12 dicembre 2026

PR #193, commit 75d5ca26. Branch remoto non creato, funzionalità non inclusa nel piano Supabase. Ricostruzione indipendente locale riuscita con 36 versioni e tre prove SQL. [Verbale e procedura di ripresa](../COLLAUDO-MODULI.md). Le prove locali non incrementano i conteggi V o R.

## Verifiche locali del 12 dicembre 2026 · PR #193

Completate le prove locali su 03, 08, 09, 10 e 11 descritte nel [verbale](../COLLAUDO-MODULI.md). Per proseguire servono un banco isolato per 11 e 03 e accesso amministrativo al provider di prova per 08, poi la stessa scena di riferimento per 09 e 10. Le prove in preview restano separate.

## Protocollo

- Identificare commit, URL di prova, progetto Supabase e migrazioni applicate. Verificare che l’ambiente sia isolato. L’ultima preview richiedeva SSO e il controllo Supabase Preview era stato saltato.
- Usare dati sintetici identificabili. Nella sessione A creare e modificare una prova. Nella B, con nuovo accesso dello stesso utente, rileggere ID, valori e unità. Per funzioni di lettura ripetere filtri e confronto con la fonte. Con un profilo non autorizzato verificare che la stessa risorsa resti inaccessibile.
- Provare dati errati, indisponibilità e ripetizione della richiesta. Controllare integrità dei dati e messaggi. Archiviare prove anonimizzate, ripristinare il banco e rimuovere solo i dati di prova eliminabili.
- Dopo il superamento dei casi funzionali e della voce V aggiornare il registro delle funzionalità, i manuali e il Masterdoc. Verificare menu desktop e mobile, ricerca e pagina. Chiudere R solo dopo la verifica della versione distribuita.

## Aggiornamento

Per ogni esito aggiungere una riga di evidenza nella scheda. Spuntare `[x]` solo con prova positiva, riaprire con `[ ]` se compare una regressione. Una prova locale non chiude V. Eseguire `npm run modules:sync` e includere il riepilogo nello stesso commit. Il comando aggiorna anche le copie pubbliche dei manuali. `npm run docs:check` controlla la coerenza. La maturità resta una decisione esplicita nel [registro](../../config/capabilities.ts).

### Attivazione dei servizi esterni · 12 dicembre 2026

Guida per ruolo e provider disponibile nelle schede 08, 09 e 11. Vedi [collegamento IoT e simulazione](FUNZIONI.md). Restano le prove reali con account di servizio e banco isolato.
