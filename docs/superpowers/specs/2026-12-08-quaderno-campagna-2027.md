# Spec — Quaderno di Campagna Digitale 2027

Data: 2026-12-08 · Stato: bozza, in attesa di approvazione utente · Piani: `docs/superpowers/plans/`

## Problema
Dal 1/1/2027 gli utilizzatori professionali devono tenere il registro dei trattamenti fitosanitari in forma elettronica strutturata (Reg. UE 2023/564, DM 30/12/2025). Il QDCA italiano collega registro, fascicolo aziendale e Piano Colturale Grafico (SIAN). Orto Mio Pro ha operazioni agricole ma il registro trattamenti perde dati e rifiuta le unità di dose del modulo.

Esenzione: orti familiari solo autoconsumo. Conformità legale richiede verifica specialistica + validazione CAA (fuori da questa spec).

## Obiettivi
1. Ogni trattamento confermato produce un record completo e leggibile da macchina.
2. L'agricoltore registra una volta sola: quaderno alimentato dalle operazioni esistenti.
3. Export CSV/PDF/JSON strutturato per agronomi e CAA.
4. Storico non cancellabile: rettifiche tracciate.
5. Predisposizione ad AGEA/SIAN (dipendenza esterna).

## Non-obiettivi
- Dichiarare conformità legale/ certificazione.
- Trasmissione diretta SIAN (richiede accesso AGEA, da verificare).
- Sostituire il CAA.

## Fase 0 — P0: correggere registrazione trattamenti
Requisiti (accettazione = test automatici):
- R0.1 Le 5 unità del modulo (`ml_per_liter`, `g_per_liter`, `g_per_sqm`, `kg_per_ha`, `l_per_ha`) e gli alias (`ml/L`, `g/L`, `g/m²`, `kg/ha`, `L/ha`) + totali (`g,kg,ml,L`) sono accettati e salvati senza perdita (DB incluso).
- R0.2 `crop_name` = coltura del filare (cultivar) o del contesto; "Coltura generica" solo se ignota.
- R0.3 `reason` derivata dal tipo trattamento (pest→`pest_control`, disease→`disease_control`, fertilization→`nutrient`, altro→`preventive`), sovrascrivibile.
- R0.4 Ora applicazione salvata (`application_time`).
- R0.5 Operatore in campo dedicato (`operator_name`, `operator_id`), non nelle note.
- R0.6 N. autorizzazione ministeriale: `registration_number` su prodotto, copiato nel registro.
- R0.7 Il registro salva l'avversità bersaglio (`target_pest`) quando il chiamante la fornisce. Il campo nel modulo di trattamento è previsto nella Fase 2.
- R0.8 Export trattamenti include riferimento filare/aiuola (`field_row_id`, `bed_row_id`) e ora.
- R0.9 Nessuna regressione: `npm run test:app` verde, `tsc` pulito.

## Fasi successive
- F1 Anagrafica aziendale (CUAA, ragione sociale) + appezzamenti ufficiali.
- F2 Registro fitosanitari UE con avversità bersaglio nel modulo, EPPO colture, BBCH, macchinario, patentino e scarico automatico del magazzino.
- F3 Quaderno unificato (vista campagna: trattamenti, concimazioni, irrigazioni, raccolte, lavorazioni) + controlli di completezza.
- F4 Storico immutabile (versioni/rettifiche), conservazione, export strutturati.
- F5 Interoperabilità AGEA/SIAN (accesso, tracciati, accreditamento) — dipendenza esterna.

## Domande aperte
- Accesso API SIAN per software terzi (AGEA/AssoSoftware).
- Tracciato export accettato dai CAA.
- Decorrenza ed eventuali termini di conservazione aggiuntivi per la singola azienda.

## Stato tecnico dell’8 dicembre 2026

Le PR #168, #169, #170, #171 e #172 coprono le Fasi 0–4. Il registro conserva le modifiche con motivazione e versione. Il formato di esportazione `ortomio-notebook-v1` è definito da Orto Mio Pro. Le verifiche sui dati e sull’accesso non costituiscono un’attestazione di conformità o di accettazione da parte di un CAA.

### Accesso AGEA e SIAN

Le [istruzioni operative AGEA n. 58, pagina 10](https://www.agea.gov.it/portale-apigw/documents/d/agea/istruzioni-operative-n-58-quaderno-di-campagna-dell-agricoltore_signed#page=10) descrivono l’uso dei servizi da parte dei CAA. L’[accordo tra AGEA e AssoSoftware](https://www.assosoftware.it/comunicati-stampa/agea-stipulato-accordo-con-assosoftware-201124/) riguarda l’interoperabilità dei gestionali. Resta da verificare l’accesso di Orto Mio Pro, diretto o tramite intermediario.

L’8 dicembre 2026 abbiamo chiesto ad AssoSoftware il referente tecnico, i tracciati, la procedura di accreditamento, le deleghe e l’ambiente di prova. Al momento del rilascio del codice non disponiamo di un tracciato ufficiale con esempio per il fascicolo né delle credenziali di collaudo.

L’interfaccia in `services/sian/sianGateway.ts` usa tipi interni. L’implementazione applicativa interrompe ogni richiesta senza chiamate di rete. Il simulatore è confinato ai test. L’importazione CSV della Fase 1 rimane una procedura manuale. Nessuna ricevuta di prova viene salvata in produzione.

### Ripresa della Fase 5

1. Registrare qui la risposta, la versione delle specifiche, il soggetto abilitato e le deleghe richieste. Conservare eventuali credenziali nei sistemi protetti.
2. Per T5.3 verificare il tracciato e un campione ufficiale privo di dati personali. Provare la corrispondenza tra CUAA, azienda, orto e particelle, la gestione dei duplicati e il rifiuto dei dati non validi.
3. Per T5.4 definire stati, errori, identificativi e ricevute sulla base del contratto ufficiale. Verificare in collaudo autenticazione, ritentativi senza duplicati, impronta del contenuto e riconciliazione delle ricevute prima di abilitare l’invio.
