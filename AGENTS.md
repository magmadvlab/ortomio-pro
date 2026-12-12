<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Collaudo dei moduli OrtoMio

Quando completi o riapri un caso dei moduli elencati in [docs/moduli/README.md](docs/moduli/README.md), aggiorna la relativa checklist e registra data, versione, ambiente ed esito nella scheda. Se cambia una funzione, allinea la guida tecnica docs/moduli/FUNZIONI.md, i capitoli interessati di docs/manual e MASTERDOC.md. Esegui `npm run modules:sync` e `npm run docs:check` e includi gli aggiornamenti nello stesso commit. Distingui sempre le prove locali dal collaudo finale.
