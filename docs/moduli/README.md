# Piano master · completamento di 11 moduli

[Masterdoc](../../MASTERDOC.md) · [Manuale tecnico per funzione](FUNZIONI.md) · [Verbali di collaudo](../COLLAUDO-MODULI.md)

Perimetro iniziale del 12 dicembre 2026, PR #193. Ogni riga apre una specifica con risultati osservati, criteri di accettazione e riferimenti tecnici. I conteggi misurano attività documentate di peso diverso. Il completamento del modulo richiede anche il collaudo finale.

<!-- progress -->
Moduli con collaudo finale completato **0/11**

| Modulo | Attività concluse | Prima verifica aperta |
|---|---:|---|
| [01 Lavorazioni](01-mechanical.md) | 6/8 | 01.V Ripetere i casi applicabili in preview con ruoli, isolamento e nuovo accesso secondo il [protocollo](README.md#protocollo). Allegare esiti e versione. |
| [02 Diario operativo](02-diary.md) | 2/7 | 02.3 Inserire una nota identificabile, correggerla, annullarla con motivo e controllare lo storico dopo nuovo accesso. |
| [03 Irrigazione](03-irrigation.md) | 2/7 | 03.3 Creare una zona e un piano programmato e verificare data e fuso dopo nuovo accesso. |
| [04 Nutrizione e trattamenti](04-nutrition.md) | 3/8 | 04.4 Stornare un intervento su due prodotti e verificare un reintegro per ciascun lotto senza duplicati. |
| [05 Export](05-export.md) | 2/7 | 05.3 Riaprire CSV, JSON, PDF e archivio ZIP sullo stesso periodo e confrontare ID e totali dove previsti, senza perdere le date limite. |
| [06 Certificazioni](06-certifications.md) | 1/6 | 06.2 Salvare e rinnovare una scheda biologica con scadenza, controllare data e storico in seconda sessione. |
| [07 Planner AI](07-planner.md) | 1/6 | 07.2 Generare una proposta per un ciclo noto, controllare rotazione, date e terreno, correggere una data prima della conferma. |
| [08 Configurazione satellite](08-satellite-config.md) | 1/6 | 08.2 Verificare che entrambe le API neghino accesso a utenti ordinari, anche senza interfaccia. |
| [09 NDVI satellitare](09-ndvi.md) | 1/6 | 09.2 Dopo la prova 08 acquisire una scena Sentinel con poligono e data noti, confrontare campione e indice con la stessa scena di riferimento. |
| [10 Prescription Maps](10-prescription-maps.md) | 1/6 | 10.2 Creare una mappa su due zone note di 1 e 2 ha, verificare somma di 3 ha e quantità totale come somma di dose per area. |
| [11 Smart Hub](11-smart.md) | 1/6 | 11.2 Associare un dispositivo fisico di prova isolato, confrontare identificativo, orario, valore e unità con il banco. |
<!-- end -->

## Ordine di lavoro

1. **Registri aziendali** — Chiudere 01 e 02 nello stesso terreno. Confrontare i dati di 03 e 04 con i registri e i file di 05. Riprendere la prova fisica di 03 quando è disponibile il banco di 11.
2. **Documenti e pianificazione** — Completare 06 e 07. Verificare che un documento o un’attività siano recuperabili in una nuova sessione.
3. **Servizi esterni** — Validare 08 prima di 09. Iniziare 10 con geometrie note e ripetere con la scena di 09. Usare solo dispositivi di prova per 11. Se manca un prerequisito registrarlo nella scheda e proseguire con le prove indipendenti.

## Protocollo

- Identificare commit, URL di prova, progetto Supabase e migrazioni applicate. Verificare che l’ambiente sia isolato. L’ultima preview richiedeva SSO e il controllo Supabase Preview era stato saltato.
- Usare dati sintetici identificabili. Nella sessione A creare e modificare una prova. Nella B, con nuovo accesso dello stesso utente, rileggere ID, valori e unità. Per funzioni di lettura ripetere filtri e confronto con la fonte. Con un profilo non autorizzato verificare che la stessa risorsa resti inaccessibile.
- Provare dati errati, indisponibilità e ripetizione della richiesta. Controllare integrità dei dati e messaggi. Archiviare prove anonimizzate, ripristinare il banco e rimuovere solo i dati di prova eliminabili.
- Dopo il superamento dei casi funzionali e della voce V aggiornare il registro delle funzionalità, i manuali e il Masterdoc. Verificare menu desktop e mobile, ricerca e pagina. Chiudere R solo dopo la verifica della versione distribuita.

## Aggiornamento

Per ogni esito aggiungere una riga di evidenza nella scheda. Spuntare `[x]` solo con prova positiva, riaprire con `[ ]` se compare una regressione. Una prova locale non chiude V. Eseguire `npm run modules:sync` e includere il riepilogo nello stesso commit. Il comando aggiorna anche le copie pubbliche dei manuali. `npm run docs:check` controlla la coerenza. La maturità resta una decisione esplicita nel [registro](../../config/capabilities.ts).
