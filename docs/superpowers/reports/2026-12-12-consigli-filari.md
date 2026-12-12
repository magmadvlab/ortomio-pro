# Verbale di collaudo locale · 12 dicembre 2026

Ambiente Supabase locale, account e colture fittizi. Migrazione applicata in laboratorio 20261212120000_row_irrigation_reminders.sql. Nessun dispositivo o servizio meteo esterno coinvolto nelle prove.

- scripts/test-row-advice.mjs verifica un filare di 10 m² senza sensori. ET₀ 5 mm, Kc 1, pioggia 3 mm ed efficienza 100%. Venti erogatori da 2 L/h portano a 20 L in 30 minuti. Scadenza anticipata spostando l’avvio della sola fixture e riaprendo la pagina. Confermati 24 minuti, un solo movimento da 16 L e 20 quote per 16 L complessivi, media 0,8 L. Restano 4 L in 6 minuti.
- Doppio avvio e conferma da altro utente respinti. Nessuna irrigazione per risposta negativa. Ripetendo la stessa conferma si ottiene lo stesso identificativo.
- Due filari di pomodoro, 10 e 20 m². Prodotto sintetico con azoto all’8% e dose 10 g/m². Proposta 0,3 kg in banda laterale. Controllati prodotto, dose, metodo e superficie della prima bozza. Zero trattamenti e applicazioni creati dalla proposta.
- npm run test:release ha superato 802 test senza omissioni. Le prove del Centro operativo sono descritte nel verbale dedicato. Il manuale è sincronizzato in 47 capitoli.

## Ripristino

Ripristinare la versione precedente del client. Lasciare la tabella e la funzione nel database isolato per preservare lo storico. Verificare i timer aperti con gli operatori prima del ritorno al client precedente. Non cancellare watering_logs, quote o promemoria. Nessuna modifica remota da annullare.

## Limiti

Il timer richiede una connessione all’avvio e alla conferma. Non genera notifiche a sistema chiuso. L’acqua indicata è una stima distribuita, non una lettura radicale. La proposta di nutrizione non sostituisce un piano agronomico. L’efficacia in campo e la taratura idraulica non sono oggetto delle prove software.
