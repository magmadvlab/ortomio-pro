# Fase 1 · Aziende e appezzamenti

8 dicembre 2026 · Piano esecutivo per la [Fase 1](2026-12-08-quaderno-campagna-fasi-1-5.md). La [specifica](../specs/2026-12-08-quaderno-campagna-2027.md) rimane in bozza. Una PR verso `main` raccoglie piano, modifica SQL, interfaccia e prove.

## Risultato atteso

In Impostazioni → Aziende e appezzamenti, il proprietario seleziona un orto e associa i suoi filari o le sue zone agli appezzamenti di un'azienda. I nuovi trattamenti conservano il riferimento valido alla registrazione. Chi non configura l'azienda continua a lavorare come prima.

## Scelte di progetto

- Il [CUAA corrisponde al codice fiscale dell'azienda](https://www.agea.gov.it/documents-apigw/documents/d/agea/circolare-agea-2023-67143-del-12-09-23-fascicolo-aziendale#page=5). Accettare il codice fiscale di 16 caratteri, anche con omocodia, oppure numerico di 11 cifre. La partita IVA rimane separata. Il controllo formale non certifica l'iscrizione.
- Tenere distinti nome dell'appezzamento, riferimento PCG facoltativo e riferimenti catastali. Un collegamento in questa versione identifica una superficie operativa con al più un riferimento catastale. Per più particelle inserire porzioni distinte, anche con lo stesso riferimento PCG. I dati manuali e CSV restano dichiarati dall'utente. [Fascicolo AGEA 2027](https://www.agea.gov.it/documents-apigw/documents/d/agea/agea-2026-0092231-allegato-istruzionioperative-fascicoloaziendale2027_signed-pdf).
- Un'azienda è riutilizzabile in più orti dello stesso proprietario. Ogni superficie può essere collegata a un filare oppure a una zona. Un filare esplicito prevale sulla zona. Nessuna deduzione dall'ultimo orto aperto.

## Passi e verifiche

1. **T1.1** Scrivere i test per normalizzazione e carattere di controllo, poi implementare `utils/cuaa.ts`. Escludere incompleti, checksum errati e valori fittizi tutti zero.
2. **T1.2** Creare profili, appezzamenti e indici univoci. Verificare su PostgreSQL con due utenti le policy di lettura e scrittura, i riferimenti tra orti, le collisioni e la riapplicazione della migrazione.
3. **T1.3–4** Esporre i metodi del provider cloud e un servizio validato. Bloccare i provider privi di persistenza cloud. Verificare con dati sintetici filari, zone, superfici e duplicati.
4. **T1.5** Offrire inserimento e modifica da Impostazioni. CSV UTF-8 con foglio, particella e superficie in ettari, comune opzionale se presente sul profilo. Anteprima con errori per riga, conferma esplicita, inserimento atomico senza sovrascritture.
5. **T1.6** Al nuovo inserimento sul registro, copiare ID e descrizione della superficie lato database per coprire ogni percorso. Mantenere invariato lo storico se cambia il collegamento. Verificare che CSV e PDF mostrino i riferimenti e che i record privi di collegamento restino leggibili.
6. **Rilascio** Eseguire i test di regressione e TypeScript. Provare la migrazione in isolamento prima della revisione. Applicarla all'ambiente di destinazione prima del rilascio del codice. In caso di regressione tornare alla build precedente conservando i dati. Nessuna riscrittura retroattiva, trasmissione al SIAN o attestazione di conformità in Fase 1.
