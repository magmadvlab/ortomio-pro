# Diario operativo e registro attività

Il diario serve a ricostruire cosa è successo, dove e quando. Usalo per verificare la storia dei lavori, senza confondere note, attività pianificate e interventi eseguiti.

## Dove andare

Apri **Diario operativo** quando la voce è disponibile per il tuo account. Le viste principali sono **Timeline** e **Diario Automatico**. Il modulo può non comparire se non è abilitato o l’archivio necessario non è disponibile.

Se non compare, continua a verificare i lavori nei registri Irrigazione, Nutrizione, Lavorazioni e Raccolti. Non ricreare un’attività soltanto perché non la vedi nel diario.

## Consultare la Timeline

1. Seleziona il giardino nella pagina.
2. Apri **Timeline** e scegli i filtri e il periodo disponibili.
3. Individua l’evento tramite data, categoria e posizione.
4. Apri il dettaglio e leggi la fonte: nota, attività o registrazione operativa.
5. Per una quantità o un intervento importante confronta anche il registro del modulo che l’ha prodotto.

## Aggiungere informazioni

Per un’irrigazione usa il registro irrigazione, per un trattamento il relativo modulo, per un lavoro il registro lavorazioni e per una raccolta il registro raccolti. Usa le note manuali del diario, dove disponibili, per osservazioni che non rappresentano una nuova esecuzione.

Scrivi cosa hai osservato, il luogo, la data e l’eventuale controllo da fare. Evita di descrivere come già eseguito un intervento soltanto programmato.

## Quando intervenire

A fine giornata confronta task e registri. Dopo un errore di salvataggio usa lo storico per capire se l’operazione esiste già. Prima di un’esportazione controlla periodo e terreno.

## Come verificare

Riapri la registrazione dalla sua fonte e dal diario, quando il collegamento esiste. I due percorsi devono descrivere lo stesso evento. Non tutti i flussi storici sono uniformi: l’assenza di una riga nel diario non dimostra da sola che l’intervento sia perso.

Per il riepilogo generato consulta [Diario automatico](./35-automated-diary.md). Per condividere dati usa [Export](./23-export-system.md).

## Quaderno di campagna

Usa il Diario per ripercorrere la giornata. Nel [Quaderno di campagna](./47-quaderno-campagna.md) puoi invece verificare i lavori per orto, anno e appezzamento. Se hai appena confermato un trattamento, premi **Aggiorna quaderno** e cerca la riga in **Trattamenti** prima di inserirla di nuovo.

Per correggere una registrazione o conservarne il motivo di annullamento, segui la procedura [Rettificare o annullare](./47-quaderno-campagna.md#rettificare-o-annullare).

## Diario operativo · verifica dei dati

Per correggere una lavorazione mostrata nella cronologia apri la voce di origine. Quando confronti il Diario con un file esportato verifica periodo e tipo di voce. Le note manuali e i lavori importati provengono da registri diversi.

Nel **Registro eventi** una lavorazione riporta superficie, durata, operatore e costo quando disponibili. Un costo pari a zero è visibile, mentre un costo mancante viene omesso. Se la lavorazione viene eliminata, alla riapertura del Diario scompare anche la voce derivata.

## Verifica operativa · dicembre 2026

Nella Timeline scegli terreno, categoria e periodo. Le finestre di 7, 30 o 90 giorni includono oggi nel fuso di Roma. Il JSON segue le righe visibili. Le note annullate restano consultabili nello storico e sono escluse dal file. Il Diario Automatico è una vista distinta.

## Schermi piccoli

Su smartphone il selettore del terreno può comparire sotto il titolo. Controlla il terreno prima di inserire una nota.

In **Export → Diario** puoi scaricare CSV e PDF degli eventi attivi salvati per il terreno. Per confrontare le note usa il loro identificativo. Il file esclude le versioni precedenti, le note annullate e le attività mostrate soltanto nella Timeline.
