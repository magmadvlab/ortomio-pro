# Interfaccia viva · Verifica della Fase A2

8 dicembre 2026 · PR #174 in bozza · In attesa della valutazione grafica.

La prova usa i componenti dell’app con dati di esempio. Per ripeterla, avvia `npm run dev`, apri `/test/living` e passa da **Meteo** a **Coltura e acqua**. Cambia dimensione, sfondo, rotazione e fase lunare. **Nelle schede** mostra il traguardo e le zone irrigue. Questa pagina è disponibile solo in sviluppo.

## A 160 pixel

![Germoglio, foglie, fiori, pomodori e irrigazione su fondo chiaro](./coltura.png)

![Sole, nuvola, pioggia, neve e luna su fondo scuro](./meteo.png)

## A 56 pixel

![Crescita e goccia a 56 pixel](./coltura-56.png)

![Meteo e luna a 56 pixel](./meteo-56.png)

## Controlli eseguiti

- Riprese del prototipo e dei nuovi modelli su fondo chiaro e scuro. Viste frontali e a 35° dei nuovi modelli. Il germoglio ora mantiene le foglioline aperte, il tutore compare con i rami e il vaso conserva la stessa dimensione.
- Sette modelli GLB originali tra 6.840 e 52.492 byte. Il validatore Khronos non ha segnalato errori o avvisi. Non decodifica l’estensione Draco, quindi la prova in Chromium ha verificato anche la lettura delle mesh con il decoder locale. [Origine e licenze](../../../../public/models/living/CREDITS.md).
- In Chromium con WebGL software il passaggio a movimento ridotto ripristina le icone statiche. Provati anche risparmio dati, due processori logici, WebGL disabilitato, perdita del contesto ed errore di rete su un GLB.
- In una finestra di 800 ms fuori schermo il contatore di `drawElements` è rimasto fermo. Lo scorrimento verso le scene ha riattivato il disegno. La home e il login non hanno richiesto modelli, decoder o risorse Three.js.
- Nessuno scorrimento orizzontale nella pagina di prova a 390 e 844 pixel. Verifiche automatiche con TypeScript, ESLint sui componenti modificati, 23 test di Interfaccia viva e 551 test dell’app complessivi sul ramo.

## Limiti da valutare

- A 56 pixel i fiocchi di neve e le nervature delle foglie perdono dettaglio. Il lato in ombra della luna si distingue meno sul fondo scuro.
- La lista irrigua limita le scene alle prime sei posizioni. Le altre zone e quelle senza una data attendibile conservano l’icona e lo stato testuale. La velocità della goccia rappresenta il tempo dall’ultima irrigazione registrata, non la portata istantanea.
- Il controllo grafico indipendente e l’approvazione dell’utente restano aperti. Le misure su dispositivi fisici, la prova con account autenticato e il bilancio delle prestazioni appartengono alla Fase E. Nessun dato di produzione è stato usato per queste anteprime.
