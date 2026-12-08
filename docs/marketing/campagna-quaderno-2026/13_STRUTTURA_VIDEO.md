# 13 — La struttura di un video che funziona

Data: 8 dicembre 2026 · Fonti: Google (metodo ABCD), linee guida Meta, analisi di agenzie e strumenti per annunci · **Stato: proposta per il CEO.**

## Le due regole di base
- **Google, metodo ABCD** (basato su decine di migliaia di annunci): **A**ttirare subito, **B** marchio presto e ripetuto (anche detto a voce), **C** creare un legame con emozione e storia, **D** dire chiaramente cosa fare.
- **Meta:** il video si capisce **senza audio** (sottotitoli e testo a schermo), formato **verticale** per il telefono, versioni brevi per far arrivare le persone alla fine.

Le agenzie concordano su una sequenza: **gancio, problema, soluzione, prova, invito.** I tempi indicati sono regole pratiche, non esperimenti controllati: vanno verificati con i nostri dati.

## La struttura in sei tempi (versione da 30 secondi)

| Tempo | Blocco | A cosa serve | Per OrtoMio |
|---|---|---|---|
| 0–3 s | **Gancio** | Fermare lo scorrimento | Una delle immagini/frasi di `12_GANCI_VIDEO.md` (es. pioggia sul quaderno) |
| 3–8 s | **Problema** | «Parla di me» | Il dubbio e la fatica del quaderno di carta, con dettagli veri |
| 5–8 s | **Marchio** | Ricordarsi chi sei | Logo OrtoMio e nome detto a voce |
| 8–20 s | **Prova** | Farlo vedere, non raccontarlo | Il telefono in campo: registra a lavoro finito, avviso sul dato mancante, il perché accanto al trattamento |
| 20–25 s | **Risultato** | Il «dopo», l'emozione | Il quaderno in ordine, la sera libera, la serenità |
| 25–30 s | **Invito** | Un solo passo | «Prenota la prova guidata», scritto e detto; «beta» visibile |

## Tre lunghezze dallo stesso materiale
- **15 s** (Reels, storie): gancio, prova in un'immagine, invito.
- **30 s** (annuncio principale su Meta): la struttura qui sopra.
- **45–60 s** (YouTube, sito): stessa struttura, con più storia nel problema e nel risultato.

## Regole di produzione
1. Testo a schermo entro 1–2 secondi; sottotitoli sempre.
2. Il marchio non aspetta la fine: logo e nome entro 8 secondi.
3. Il gancio deve portare dentro la storia, non essere un trucco staccato.
4. Niente inquadrature ferme e lunghe all'inizio.
5. La prova è il prodotto che lavora: non abbiamo ancora testimonianze vere, quindi la dimostrazione è la nostra prova.
6. Un solo invito all'azione.
7. I ganci si consumano: prepararne più di uno e cambiarli quando i risultati calano.

## Inquadrature: come si compone ogni parte (30 s, circa 12–15 inquadrature)

| Parte | Durata | Inquadrature | Tipo di inquadratura | Durata di ogni inquadratura | Audio e testo |
|---|---|---|---|---|---|
| **1. Gancio** | 0–3 s | 1–2 | **Dettaglio** stretto e inatteso (pioggia sul quaderno, mano che cerca una data) | 1–1,5 s | Frase forte scritta sul primo fotogramma |
| **2. Problema** | 3–8 s | 2–3 | **Primo piano** del volto + **dettaglio** delle mani e della carta | 1,5–2 s | Voce sul dolore; sottotitoli |
| **3. Marchio e svolta** | 6–8 s | 1 | **Stacco netto**: dalla carta al telefono in mano, in campo | 1–2 s | Logo piccolo in angolo; nome detto a voce |
| **4. Prova** | 8–20 s | 4–5 | **Piano medio** (scende dal trattore) + **schermo a tutto quadro** + **dettaglio** del dito che conferma | 2–3 s (schermo fino a 4 s) | Voce sui benefici; testo che evidenzia l'avviso e il perché |
| **5. Risultato** | 20–25 s | 2 | **Campo largo** caldo (sera, casa) + **primo piano** sereno | 2–3 s | Musica sale; una frase sola |
| **6. Invito** | 25–30 s | 1 | **Cartello** fisso: logo, promessa, «Prenota la prova guidata», «beta» | 3–5 s | Invito detto e scritto |

**Ritmo:** stacchi veloci all'inizio (gancio e problema), più respiro nel risultato. In media un'inquadratura ogni 2 secondi.
**Verticale 9:16:** soggetto al centro, testo nel terzo alto, lontano dai bordi dove l'app mette i pulsanti.
**Colore:** il «prima» in toni scuri e caldi, il «dopo» con luce piena: il contrasto racconta il cambiamento.

## Come si monta: l'ordine di lavoro

| Passo | Cosa si fa | Perché in quest'ordine | Nel nostro sistema |
|---|---|---|---|
| 1 | **Voce** registrata e approvata | La voce dà i tempi a tutto il resto | ElevenLabs, poi `scripts/align_voice.py` per i tempi di ogni parola |
| 2 | **Montaggio grezzo**: le inquadrature in fila, blocco per blocco, sotto la voce | Si vede subito se la storia regge | Composizione Remotion con le riprese in `public/footage` |
| 3 | **Taglio fine**: si accorciano le inquadrature, si taglia sul movimento, l'audio della scena dopo entra un attimo prima dell'immagine | Dà ritmo e fluidità | Durate in fotogrammi in Remotion |
| 4 | **Schermate del prodotto**: modulo, avviso, il perché | Sono la prova: vanno messe sui tempi della voce | Componenti UI già pronti (`ui.tsx`) |
| 5 | **Testo a schermo e sottotitoli** | Il video deve funzionare senza audio | Componente `Captions` |
| 6 | **Marchio e cartello finale** | Logo entro 8 secondi e invito chiaro | `LogoCard`, `EndCard` |
| 7 | **Suono**: rumori veri (pioggia, trattore, penna), poi musica sotto la voce | I rumori rendono vera la scena; la musica dà l'emozione | Tracce audio in Remotion |
| 8 | **Colore**: «prima» scuro e caldo, «dopo» luminoso | Il contrasto racconta il cambiamento | Filtri sulle riprese |
| 9 | **Ganci**: si montano per ultimi, 2–3 versioni intercambiabili sullo stesso corpo | Così si provano più ganci senza rifare il video | Una composizione per gancio |
| 10 | **Versioni**: dal 30 s si ricavano 15 s e 9:16; dal materiale lungo il 45–60 s | Un solo lavoro, più formati | Composizioni Titolare/Brevi/Vertical |
| 11 | **Controllo**: guardarlo senza audio, sul telefono, e solo i primi 3 secondi | Così lo vede il cliente | Render MP4 e verifica con ffprobe |

## Riprova sociale: cosa usiamo al suo posto
Lo schema classico mette la riprova sociale (recensioni, numeri, clienti) tra 20 e 25 secondi. Oggi non abbiamo clienti con risultati misurati e non li inventiamo. Al suo posto:
1. **Dimostrazione**: il prodotto che lavora sullo schermo.
2. **Trasparenza**: «beta, provala con noi» (ammettere un limite aumenta la fiducia).
3. **Più avanti**: testimonianze vere dei clienti beta, con nome, volto e consenso.

## Risorse per studiare
- [TikTok Creative Center](https://ads.tiktok.com/business/en/creative-center): annunci migliori per settore, con il grafico di dove la gente smette di guardare.
- [Libreria inserzioni di Meta](https://www.facebook.com/ads/library): cosa pubblicano i concorrenti in Italia (cercare xFarm, Image Line, «quaderno di campagna», paese Italia). Gli annunci attivi da più di 60 giorni sono quelli che funzionano.
- [Meta Blueprint — strategia creativa](https://it-it.facebook.com/business/learn/courses/creative-strategy): corsi gratuiti su video verticali, ritmo, sottotitoli.
- [Google — indicazioni creative per YouTube](https://support.google.com/google-ads/answer/18061165?hl=en): metodo ABCD.

## Come si misura
| Metrica | Cosa dice |
|---|---|
| **Hook rate** (visualizzazioni da 3 s / impressioni) | Il gancio ferma? |
| **Hold rate** (chi arriva a metà o in fondo) | La storia tiene? |
| **Clic sul link** | L'invito convince? |
| **Prove guidate prenotate** | Il video vende? È la metrica che decide |

## Fonti
- [Google — ABCD dei video efficaci](https://support.google.com/google-ads/answer/14783551)
- [Think with Google — buone pratiche creative YouTube](https://business.google.com/us/think/future-of-marketing/creative-best-practices-youtube-ads/)
- [Search Engine Journal — consigli di Facebook per i video](https://www.searchenginejournal.com/facebooks-11-tips-for-better-video-ads/416559/)
- [Social Media Today — consigli video di Meta](https://www.socialmediatoday.com/news/Meta-Shares-Key-Video-Ad-Tips/638814/)
- [Segwise — anatomia di un video che funziona](https://segwise.ai/blog/anatomy-top-performing-video-ad-frame-by-frame)
- [Benly — strutture dei video pubblicitari](https://benly.ai/learn/ad-creative/video-ad-structure-frameworks)
- [Sovran — anatomia del video a risposta diretta](https://sovran.ai/blog/direct-response-video-ad-formula)
