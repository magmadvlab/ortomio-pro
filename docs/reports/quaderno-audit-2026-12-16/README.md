# Audit del Quaderno di campagna

**Verbale iniziale.** Per lo stato successivo alle correzioni consulta il [ricollaudo](RICOLLAUDO.md) e le matrici [prima](matrice.csv) e [dopo](matrice-dopo.csv).

**OrtoMio Pro · 16 dicembre 2026 · versione 2603bbf3 · Italia**

## Quattro problemi riprodotti in Chrome

Il rischio più grave è che il riepilogo mostri un totale apparentemente completo anche quando ha escluso una registrazione. Nella prova sui reflui il Quaderno ha indicato **2 kg di azoto invece dei 4 kg documentati**. In un altro caso la raccolta senza campo è rimasta fuori dal controllo della carenza.

| Priorità | Cosa ha visto l’operatore | Decisione proposta |
| --- | --- | --- |
| **P0 · R4** | Due apporti, un solo intervento nel riepilogo dei reflui. | Evidenziare le voci incerte e sospendere i confronti incompleti. |
| **P0 · R1** | Raccolta senza campo il giorno dopo il trattamento. Nessun avviso specifico di carenza. | Mostrare le raccolte escluse e chiedere di identificare il campo. |
| **P0 · R3** | Le quote compaiono nel JSON, ma il confronto tecnico si ferma. | Usare le quote storiche e dichiarare i limiti del calcolo per campo. |
| **P1 · R2** | Due porzioni di un unico passaggio producono un intervallo di zero giorni. | Distinguere il passaggio dalle righe che lo descrivono. |

### Come leggere i risultati

- **100 prove mirate nuove** · 91 superate e 9 scostamenti riconducibili ai quattro problemi. I criteri includono controlli di prudenza proposti per OrtoMio.
- **6 campagne sintetiche** · 15 controlli comuni ripetuti per azienda, 90 esiti positivi. Questi percorsi non esercitano da soli tutti i casi limite.
- **152 test esistenti** · Tutti superati nella selezione di regressione. Le quattro riproduzioni in Chrome confermano gli scostamenti già contati.

> **Rilascio da sospendere.** Mantenere la PR #200 in bozza. Consentire sempre di documentare quanto già eseguito. Dove i dati non bastano, rendere visibile il motivo per cui una verifica rimane aperta.

Il collaudo si è svolto in locale con dati artificiali. Non certifica la conformità di un’azienda, l’autorizzazione di uno specifico impiego o l’idoneità di un prodotto alimentare.

---

## Sei campagne e una richiesta di controllo

Sei profili aziendali distinti, sei orti, un account di prova titolare e un altro account estraneo. Ogni campagna comprende carico, lavorazione, concimazione, irrigazione, trattamento, raccolta e due uscite con DDT. Per le colture annuali è presente anche la semina. La prova commerciale termina alla consegna simulata.

| Profilo | Coltura simulata | Righe nel JSON | Residuo della prima raccolta |
| --- | --- | --- | --- |
| ORT · Orticola | Pomodoro | 7 | 20 kg su 45 |
| BIO · Biologica | Melo | 5 | 5 kg su 30 |
| VIT · Viticola | Vite | 5 | 65 kg su 90 |
| ZOO · Zootecnica | Mais | 6 | 95 kg su 120 |
| REG · Due regioni | Frumento | 6 | 55 kg su 80 |
| COO · Cooperativa | Olivo | 5 | 35 kg su 60 |

Le regioni sono rappresentate da due unità di prova. Il confronto territoriale usa regole sintetiche. Il profilo BIO e il profilo cooperativa simulano la gestione agricola, senza iscrizioni reali o deleghe esterne. Gli abbinamenti tra catalogo e coltura servono esclusivamente a provare il software.

### Ricostruzione delle consegne

Per ogni prima raccolta sono uscite quantità di 10 e 15 kg a due clienti. Ripetendo il primo invio non è comparso un terzo DDT. Il sistema ha respinto una consegna eccedente di 1 kg. Dalle righe dei DDT è stato possibile risalire al raccolto e ai due destinatari. Per ORT la seconda raccolta è rimasta fuori da queste uscite.

### Ispezione simulata

In Chrome sono state verificate le ricerche per lotto, termine assente e principio attivo. Per ogni azienda sono stati estratti JSON, CSV e PDF con verifica dell’impronta SHA-256. L’altro account non ha ottenuto il JSON. I sei PDF hanno restituito il testo del lotto con lo strumento di lettura.

**Limite operativo** · I nomi dei clienti non figurano nel JSON generale provato. Per la tracciabilità occorrono anche le partite in uscita e i DDT. Si tratta di una dipendenza documentale. La prova non include un richiamo reale, vendite al dettaglio, fatture o notifiche alle autorità.

---

## R4 e R1 · Prevenire omissioni silenziose

### R4 · Azoto da reflui · P0

**Come riprodurre.** Nello stesso campo da un ettaro registrare due movimenti distinti di 100 kg con titolo di azoto al 2%. Nei dati integrativi usare «liquame» e «liquame bovino» senza la classificazione strutturata di refluo liquido. Nei controlli il prospetto riporta un solo intervento e 2 kg N/ha. Nel caso sintetico entrambi gli apporti sono documentati come reflui.

**Perché accade.** In notebookNitrateControl.ts, in assenza di analisi o indicatore esplicito, il confronto usa un elenco breve di diciture esatte. La riga sconosciuta può uscire dal calcolo prima che venga segnalata come incompleta.

**Specifica per sviluppo e referente agronomico**

1. Registrare categoria, origine, fonte, data e grado di conferma sul singolo movimento. Il testo libero suggerisce una categoria da confermare. Per miscele, digestati e materiali di origine incerta chiedere la classificazione pertinente.
2. Separare azoto documentato, movimenti non classificati e quantità non calcolabili. Se il perimetro è incerto sospendere l’esito di confronto e riportare i motivi in pagina, JSON, CSV e PDF.
3. Per lo storico proporre una revisione tracciata. Non riscrivere automaticamente apporti vecchi o ricavare titoli dal nome.

**Accettazione A42–A45 e A50.** Due voci da chiarire o confermate devono essere rintracciabili. Dopo la conferma di entrambe, 4 kg N su un ettaro. Prima della conferma, subtotale esplicitamente parziale. Tenere separati i concimi minerali e gli annullamenti. Verificare anche la base di calcolo aziendale prevista dalla disciplina applicabile.

### R1 · Raccolta priva di localizzazione · P0

Il 4 aprile viene registrato un trattamento con intervallo sintetico di sette giorni. Il 5 aprile compare una raccolta della stessa coltura senza campo. In Chrome la sezione indica che non ha trovato sovrapposizioni nei dati confrontabili. Un avviso sulla prima annotazione non risolve il controllo della carenza.

**Accettazione A06.** In harvestWarnings e nella pagina del Quaderno separare «da confrontare», «possibile sovrapposizione» e «nessuna coincidenza». Rendere apribile la raccolta esclusa. Collegandola al campo interessato deve comparire l’avviso. Su un campo diverso, l’avviso specifico deve sparire. Evitare abbinamenti automatici basati solo sul nome della coltura.

---

## R3 e R2 · Ricostruire il lavoro in campo

### R3 · Un intervento su più appezzamenti · P0

**Prova A31.** Un solo trattamento da 10.000 m² interessa due appezzamenti. I dati integrativi e il JSON riportano 4.000 e 6.000 m². Nel confronto con etichette e piani il sistema risponde «Storico non ripartibile tra le unità». La verifica della singola dose può precedere l’interruzione. Restano esclusi i passaggi successivi dello storico per campo.

**Causa.** campaignNotebookService.ts mantiene le unità multiple e lascia vuoto il campo singolo. notebookTechnicalReview.ts interrompe il confronto quando manca quel campo singolo. Il controllo dei dati integrativi riconosce le quote, come confermano A32 e A33.

**Specifica per registro, confronto ed esportazione**

- Leggere le quote della stessa revisione, verificare campo, data e somma. Usare l’identità stabile di ciascun campo. Conservare il riferimento all’operazione originale.
- Calcolare per unità soltanto ciò che è sostenuto dalle informazioni registrate. Una quota di superficie non dimostra l’uniformità della distribuzione né la coincidenza di due porzioni.
- Esporre eventuali incertezze distinte per quantità, storico e area. Senza prove sufficienti non attribuire quantità proporzionali per ipotesi.

**Accettazione.** Un solo intervento nel totale aziendale, due riferimenti per campo, quote corrette nei filtri e nessun raddoppio in stampa. Ripetere dopo rinomina, rettifica e annullamento.

### R2 · Due righe di un unico passaggio · P1

**Prove A28 e A29.** Stesso giorno, campo, prodotto e codice X. Due righe da 5.000 m², identificate come Nord e Sud. Il confronto riporta due passaggi e un intervallo insufficiente di zero giorni.

**Specifica.** Separare l’identificativo del passaggio dalle righe di prodotto e dai prelievi di magazzino. Collegare solo quote esplicitamente confermate come parti dello stesso lavoro. Conservare le singole quantità. Se le fonti sono ambigue chiedere conferma. La sola coincidenza temporale non basta.

**Accettazione.** Per X confermato, un passaggio senza confronto con sé stesso. Con due codici indipendenti mantenere due passaggi e gli eventuali avvisi. Ripetere su due prodotti, due lotti e un annullamento parziale. Proteggere A25–A27 e A30.

---

## Copertura delle 15 aree · 1–8

Gli identificativi A rimandano alle prove mirate, E ai test preesistenti. I riferimenti N sono descritti nelle ultime due pagine. Le priorità sono proposte di sviluppo.

| Area e fonti | Verifiche svolte e rischio residuo |
| --- | --- |
| **1. Autorizzazioni** · N1, N2 | A10–A17. Precompilazione, revoca, stato sospeso, scadenze e lotto. Provare ancora decreto temporaneo, periodo di utilizzo scorte e impieghi storici con fonti divergenti. |
| **2. Prodotto e coltura** · N1, N2 | A18–A22 e A67–A71. Coltura, avversità, date e versioni sovrapposte. Le fonti tecniche sono simulate. Prima di concludere occorre la versione applicabile dell’etichetta. |
| **3. Dosi e passaggi** · N1 | A23–A31. Trovati R2 e R3. Provare anche due formulati differenti con la stessa sostanza quando la prescrizione riguarda il cumulato. |
| **4. Raccolta** · N1, N3 | A01–A09. Intervallo esplicito, sconosciuto o zero. Aperto R1. Aggiungere raccolte scalari, aree incomplete e due prodotti con intervalli diversi. |
| **5. Rientro** · N1, N5 | Verifica del codice. Il dato orario è previsto in alcune schede prodotto. Non è stato dimostrato che generi un avviso nel lavoro successivo. Simulare una squadra su area trattata prima e dopo il termine documentato. |
| **6. Fasce di rispetto** · N1, N5 | E83–E84 verificano controlli territoriali specifici. Non provano tutte le fasce di etichetta. Servono geometrie, distanza, data, restrizioni e mitigazioni applicabili. |
| **7. Operatori e macchine** · N5 | A52–A53. Scadenze presenti e superate. Verificare mancata scadenza, sostituzione del mezzo, esenzione documentata e contoterzista con più operatori. |
| **8. Reflui** · N6, N7 | A40–A51. Aperto R4. Verificare gli apporti misti, la classificazione per prodotto e il recupero dei dati storici senza ricostruzioni arbitrarie. |

> **Regola di lettura** · «Non verificabile» deve spiegare quale dato manca. Un esito tecnico positivo su una singola voce non dà il via libera all’intera operazione.

---

## Copertura delle 15 aree · 9–15

| Area e fonti | Verifiche svolte e rischio residuo |
| --- | --- |
| **9. Divieti di spandimento** · N6, N7 | A77–A84. Coerenza tra regione, zona, fonte e periodo. Non è stato provato il bollettino reale del giorno. Simulare due campi soggetti a prescrizioni diverse nelle stesse 24 ore e una fonte non disponibile. |
| **10. Nutrienti** · N6, N7, N10 | A85–A91 ed E47–E52. Titoli sconosciuti, massa e volume, fosforo elementare e ossido. Distinguere bilancio agronomico, azoto da effluenti e criterio previsto per l’azienda. |
| **11. Rintracciabilità** · N8 | Sei campagne, due destinatari per prima raccolta, quantità residue e ripetizione del DDT. Provare ancora acquisto esterno, frazionamento, trasformazione e aggregazione di lotti. |
| **12. Ritiro e richiamo** · N8 | Esercitazione interna di risalita ai clienti. Mancano blocco di nuove uscite, resi, valutazione del rischio, tempi, contatti e verifica di chiusura. Nessuna comunicazione reale. |
| **13. Biologico** · N9 | A34–A39 e A72–A76, E92–E94. Identità e stato del formulato, storico del rame e documenti. Da provare separazione BIO/convenzionale, conversione, giacenze e bilancio di massa su filiera mista. |
| **14. Analisi** · N8 | A92–A97. Ispezione, trattamento, impronta e periodo. Resta da collegare l’esito a campione, metodo, sostanza, matrice e partite potenzialmente interessate. Un allegato valido non dimostra un esito favorevole. |
| **15. Difesa integrata e PAC** · N5, N10 | A63–A66, E53–E56 ed E85–E89. Coerenza del rilievo, impegno, campagna e prove. Verificare motivazione, eccezioni e disciplinare realmente applicabile. Nessun invio al SIAN. |

### Simulazione successiva proposta

Con un tecnico e dati autorizzati, inserire un referto dubbio relativo a una raccolta già divisa tra due destinatari. Tracciare il campione, isolare la quantità residua e ricostruire le consegne. Verificare che un secondo raccolto estraneo rimanga separato. Cronometrare la produzione del fascicolo e documentare le decisioni. Per eventuali azioni reali applicare la procedura dell’operatore competente.

---

## Riferimenti e limiti di applicazione

**N1 · Utilizzo e registrazione.** [Regolamento CE 1107/2009](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX%3A32009R1107), in particolare artt. 46, 53, 55 e 67. Verificare le condizioni di impiego, le disposizioni per il caso concreto e la data pertinente. Per le etichette considerare il [regolamento 547/2011](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX%3A32011R0547) e le disposizioni transitorie del [regolamento 2026/1123](https://eur-lex.europa.eu/legal-content/IT/TXT/PDF/?uri=CELEX%3A32026R1123), applicabile dal 1° gennaio 2028. L’evoluzione delle etichette non impone da sola una funzione di scansione nel Quaderno.

**N2 · Fonti italiane per i formulati.** [Banca dati del Ministero della Salute](https://www.salute.gov.it/new/it/tema/prodotti-fitosanitari/banca-dati/) e [autorizzazioni in emergenza](https://www.salute.gov.it/new/it/tema/prodotti-fitosanitari/autorizzazioni-situazioni-emergenza-fitosanitaria-art-53-reg-11072009/). La presenza in elenco non risolve da sola la verifica dell’impiego storico.

**N3 · Registro italiano.** [D.Lgs. 150/2012, art. 16, testo originario](https://www.gazzettaufficiale.it/atto/serie_generale/caricaArticolo?art.versione=1&art.idGruppo=0&art.flagTipoArticolo=0&art.codiceRedazionale=012G0171&art.idArticolo=16&art.idSottoArticolo=1&art.idSottoArticolo1=10&art.dataPubblicazioneGazzetta=2012-08-30&art.progressivo=0). Distinguere annotazione, raccolta e conservazione. Il termine amministrativo di registrazione e l’intervallo di carenza dell’etichetta rispondono a domande diverse. Per chi registra per terzi verificare ruolo ed evidenze.

**N4 · Registri elettronici.** [Regolamento UE 2023/564 consolidato](https://eur-lex.europa.eu/legal-content/IT/TXT/PDF/?uri=CELEX%3A02023R0564-20251123), [modifica 2025/2203](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX%3A32025R2203) e [decreto italiano 30 dicembre 2025, art. 1](https://www.gazzettaufficiale.it/atto/serie_generale/caricaArticoloDefault/originario?atto.codiceRedazionale=26A01955&atto.dataPubblicazioneGazzetta=2026-04-23&atto.tipoProvvedimento=DECRETO). Il decreto riguarda la conversione dei registri 2026 entro il 31 dicembre 2026. Per il 2027 verificare le disposizioni applicabili alla campagna. A57–A62 e A98–A100 coprono casi di scadenza e responsabilità. La prova riguarda il calcolo locale.

**N5 · Uso sostenibile.** [Direttiva 2009/128/CE](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=celex%3A32009L0128), artt. 8, 11, 12 e 14 e allegato III. In Italia verificare il D.Lgs. 150/2012 e le misure del [Piano di azione nazionale](https://www.gazzettaufficiale.it/eli/gu/2014/02/12/35/sg/pdf#page=72) applicabili al caso. Le date del controllo funzionale e i limiti di rientro richiedono presupposti diversi.

**N6 · Effluenti e acque.** [Direttiva 91/676/CEE](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=celex%3A31991L0676) e [decreto italiano 25 febbraio 2016](https://www.gazzettaufficiale.it/atto/vediMenuHTML?atto.codiceRedazionale=16A02762&atto.dataPubblicazioneGazzetta=2016-04-18&tipoSerie=serie_generale&tipoVigenza=originario). Le classificazioni e i criteri di calcolo vanno verificati con l’attuazione regionale. Non attribuire a tutto il digestato un’unica categoria.

---

## Fonti territoriali e piano di correzione

**N7 · Regioni campione.** [Emilia-Romagna, regolamento 2/2024](https://demetra.regione.emilia-romagna.it/al/articolo?urn=er%3Aassemblealegislativa%3Aregolamento%3A2024%3B2), [bollettino 2026](https://agricoltura.regione.emilia-romagna.it/novita/notizie/2026/ottobre/30-ottobre-riprende-emissione-bollettino-nitrati-aria) e [Lombardia, stagione 2026/27](https://www.regione.lombardia.it/agricoltura/direttiva-nitrati/divieti-utilizzazione-agronomica-stagione-autunno-vernina-2026-2027). Conservare fonte, territorio, data e versione. I due esempi non coprono tutte le regioni.

**N8 · Filiera alimentare.** [Regolamento CE 178/2002, artt. 18 e 19](https://eur-lex.europa.eu/eli/reg/2002/178/oj?locale=it), [regolamento 852/2004, allegato I](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=celex%3A32004R0852R%2801%29) e [regolamento 396/2005 sui residui](https://eur-lex.europa.eu/legal-content/it/TXT/?uri=CELEX%3A32005R0396). Distinguere rintracciabilità, registrazioni della produzione primaria e valutazione dei risultati analitici. Ritiro e richiamo dipendono dai presupposti del caso.

**N9 · Biologico.** [Regolamento 2021/1165](https://eur-lex.europa.eu/eli/reg_impl/2021/1165/ita) e [regolamento 2021/771, art. 1](https://eur-lex.europa.eu/eli/reg_del/2021/771/2021-05-11/ita). Per aziende interessate verificare anche la disciplina di base e il controllo dell’organismo competente.

**N10 · Condizionalità.** [Istruzioni AGEA 2026](https://www.agea.gov.it/documents-apigw/documents/d/agea/agea-2026-0069546-allegato-istruzioni_operative_condizionalita_2026_signed-pdf). Verificare campagna, beneficiario, organismo pagatore e impegni effettivi. Le certificazioni private vanno tenute separate dagli obblighi generali.

### Ordine di lavoro e condizioni di uscita

1. **Registro e dati agronomici** · R4 e R1 per primi. Evidenziare conteggi incompleti ed esclusioni. Verificare con lo specialista le categorie di materiale e le corrispondenze tra raccolta e area.
2. **Storico ed esportazioni** · R3 prima di R2. Modellare quote e passaggi, preservare le revisioni e confrontare vista aziendale, dettaglio, JSON e stampe.
3. **Collaudo** · Ripetere A01–A100, le sei campagne e la regressione. Richiedere prove su dati rappresentativi e conservare gli esiti prima e dopo ogni correzione.
4. **Rilascio** · Chiudere anche T11a, T12b e T14d della PR #200. Restano dispositivi fisici, conferma documentale del destinatario e politica aziendale delle copie. Nessuna migrazione o modifica in produzione durante questo audit.
