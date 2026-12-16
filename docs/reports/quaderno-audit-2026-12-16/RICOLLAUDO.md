# Quaderno di campagna · 342 verifiche superate

**16 dicembre 2026 · OrtoMio Pro · correzioni R1–R4 sulla base 2603bbf3**

Nelle sei campagne simulate sono rientrati tutti e nove gli scostamenti del primo collaudo. Il controllo della carenza distingue la posizione sconosciuta dalla coincidenza di campo. Il prospetto dei reflui segnala quando i dati non bastano per il confronto.

| Gruppo | Prima | Dopo |
| --- | --- | --- |
| Prove mirate | 91 su 100 | **100 su 100** |
| Sei campagne | 90 su 90 | **90 su 90** |
| Regressione | 152 su 152 | **152 su 152** |
| Totale | 333 su 342 | **342 su 342** |

## Cosa cambia per chi usa il Quaderno

**R1 · Raccolta senza campo.** La voce si apre dall’avviso. In Chrome abbiamo collegato la raccolta prima al campo trattato e poi a un campo diverso. Il messaggio è passato da «Da confrontare» a «Possibile sovrapposizione» e poi è scomparso. Il database ha respinto un campo di un altro orto.

**R2 · Due porzioni dello stesso lavoro.** Nord e Sud con codice comune contano come un passaggio. È scomparso il falso intervallo di zero giorni. Le quantità dei lotti restano distinte. Due lavori con codici diversi conservano il controllo dell’intervallo.

**R3 · Un lavoro su due campi.** Il confronto mostra 4.000 m² e 6.000 m² con un passaggio per campo. Nella prova di stampa con dettaglio attivo compaiono una volta ciascuno, come nel CSV e nel JSON. Senza prove sulla distribuzione del prodotto restano indeterminate la dose annua per campo e la quantità di rame.

**R4 · Azoto da reflui.** Nel caso di prova da un ettaro compaiono entrambi i movimenti. I 2 kg iniziali sono indicati come parziali e il confronto per ettaro è sospeso. Dopo aver confermato le due voci con origine, fonte e data, il prospetto mostra **4 kg N/ha**. I tre formati di esportazione riportano la sospensione prima della conferma e la fonte dopo la conferma.

---

## Come abbiamo verificato i risultati

**Ambiente.** Build di produzione eseguita in locale con Next.js, Chrome e Supabase isolato. Sei campagne con dati artificiali, un titolare e un secondo account estraneo. Le prove hanno coperto orticoltura, biologico, viticoltura, zootecnia, due regioni e cooperativa.

**Confronto con il primo collaudo.** Abbiamo confrontato i 342 identificativi e gli scenari prima e dopo le modifiche. I codici aziendali di prova vengono rigenerati e confrontati con quelli attesi per ciascuna esecuzione. Le nove prove inizialmente fallite erano A06, A28, A29, A31, A42–A45 e A50. Le riproduzioni in Chrome completano le prove mirate e non aumentano il conteggio.

**Controlli aggiuntivi.** Quattro nuovi test coprono campi mancanti, lotti e prodotti distinti, filtri, rinomina, rettifica, annullamento e classificazione dei singoli movimenti. La suite di rilascio, che comprende anche test già contati, ha superato **888 prove su 888** senza esclusioni. Le due verifiche inizialmente fallite sugli schemi JSON sono rientrate dopo l’allineamento delle versioni 1 e 2. Sono stati controllati i sei PDF e le impronte delle esportazioni.

## Condizioni prima del rilascio

- Applicare in un ambiente di prova la migrazione 20261216123000 dopo quelle della PR #200. La verifica locale ha incluso due applicazioni consecutive e il rifiuto di integrazioni incomplete o riferite ad altri movimenti.
- Convalidare con il referente agronomico le categorie storiche e i casi misti su dati rappresentativi. Il calcolo per campo non stabilisce il rispetto della media aziendale.
- Restano aperti i controlli esterni della PR #200 su due dispositivi fisici con memoria esaurita, ricezione effettiva dei documenti da parte del committente e politica di conservazione delle copie.

**Esito locale positivo.** La PR dedicata rimane in bozza. Nessun aggiornamento in produzione, invio al SIAN o certificazione di conformità aziendale.
