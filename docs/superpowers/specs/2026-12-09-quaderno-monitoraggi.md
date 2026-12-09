# Monitoraggi nel Quaderno di campagna

| Voce | Uso nel Quaderno | Archivio riutilizzato |
| --- | --- | --- |
| Gestione soglie di intervento | Registra fonte, coltura, avversità, misura, valore, decorrenza e stato per campagna e appezzamento o intero orto. Una modifica aggiunge una versione. | Unità produttive del Piano di coltivazione. |
| Trappole e rilievi visivi | Registra catture per trappola al controllo oppure percentuale di piante colpite. Conserva l’identificativo della soglia applicata. | I lotti provengono dal Magazzino trappole. Le letture dell’Oliveto mantengono il proprio esito originale e sono consultabili a livello di orto. |
| Ispezione in campo | Registra data, campo, esito e osservazioni. Può collegare un rilievo dello stesso campo o documentare lo scouting già in agenda. | Scouting del registro interventi per orto, anno programmato e zona associata al campo. |

Una soglia del campo ha precedenza su una dell’orto. A parità di ambito vale la versione più recente efficace il giorno del rilievo. A parità di decorrenza vale l’ultima registrata. Una disattivazione specifica sospende il confronto per quell’ambito. La soglia è raggiunta a partire dal valore indicato. I risultati storici conservano la versione scelta al salvataggio.

## Persistenza e collaudo

In questa fase le scritture usano un registro versionato nel browser per account e orto. Il collegamento di un lotto è descrittivo. Gli scarichi di magazzino e gli aggiornamenti dell’agenda seguono i flussi dei rispettivi moduli. Gli orti archiviati consentono la consultazione.

Il file SQL 20261209170000_notebook_monitoring.sql prepara le tabelle di soglie e rilievi. Per il futuro trasferimento, importare prima i lotti e le versioni di soglia, mantenere gli UUID dei rilievi e verificare orto, campo e categoria trappole. Il verbale va associato all’intervento di tipo scouting esistente, oppure importato come nuova ispezione di quel tipo, conservando esito e riferimento al rilievo nei parametri. Il trasferimento e il suo collaudo su database sono una fase successiva.

Per la verifica locale, registrare una soglia di prova, un rilievo pari alla soglia e un’ispezione collegata. Controllare isolamento tra orti, filtri di campagna e campo, consultazione su mobile e rilettura dopo il ricaricamento.

## Collegamento con i trattamenti

Dal dettaglio di un trattamento si possono associare più rilievi locali. Ogni associazione conserva identificativo, revisione e data del trattamento al momento della scelta. Il rilievo identifica il giorno del controllo e la versione della soglia usata. Sono selezionabili i rilievi entro la data del trattamento, anche della campagna precedente, dello stesso campo o dell’intero orto e della stessa coltura quando indicata. La stessa coppia trattamento-rilievo si può registrare una volta per revisione. Dopo una rettifica le associazioni delle revisioni precedenti restano consultabili.

Il file SQL 20261209180000_notebook_treatment_readings.sql predispone il collegamento per il futuro trasferimento. In importazione verificare la revisione e la data contro il registro o il suo storico, quindi risolvere la data del rilievo dal suo UUID.
