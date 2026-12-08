# Piano — Campagna «Quaderno di campagna digitale: è un obbligo»

Spec: `docs/superpowers/specs/2026-12-08-campagna-quaderno-obbligo.md` · Data: 8 dicembre 2026

| Passo | Ruolo | Output | Stato |
|---|---|---|---|
| 1. Leggere gli atti forniti (Reg. UE 2026/148, Reg. UE 2023/564, GU n. 94/2026, DM 17/6/2026, AGEA IO 121/2026) | analista normativo | appunti | fatto |
| 2. Scheda fonti con fatti, ipotesi, raccomandazioni | analista normativo | `01_FONTI_NORMATIVE.md` | fatto |
| 3. Brief, calendario, KPI | stratega | `02_BRIEF_CAMPAGNA.md` | fatto |
| 4. Copy per canale | copywriter | `03_COPY_ANNUNCI.md` | fatto |
| 5. Copione video 16:9 e 9:16 | produttore video | `video-ortomio/copione-quaderno-v1.md`, `narrazione-quaderno-v1.txt` | fatto |
| 6. Voce Adriatico (ElevenLabs `eleven_v4`), taglio per frase, tempi | produttore video | `public/audio/adriatico/quaderno-*.mp3` (non versionati), `timings-quaderno.json` | fatto |
| 7. Composizione Remotion e render | produttore video | `src/ortomio/Quaderno.tsx`, `out/quaderno-16x9.mp4`, `out/quaderno-9x16.mp4` | fatto |
| 8. Controllo fotogrammi e audio, lint e type-check | verificatore | `npm run lint` verde | fatto |
| 9. Revisione claim | verificatore claim | `05_REVISIONE_CLAIM.md` | fatto |
| 10. Approvazione utente, budget, pubblicazione | utente | — | da fare |

## Rischi
- La voce sintetica può leggere male sigle e numeri: si scrivono per esteso nel testo parlato, in cifre nei sottotitoli.
- Le riprese stock non sono nel repository (cartella ignorata): il video usa solo grafica e schermate demo.
- Gli MP4 e l'audio non si versionano (`out/`, `public/audio` sono ignorati): si consegnano come file.
