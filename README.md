# doc_system

A document Q&A reading tool: ask a question, get an answer drawn only from your own
documents, with every claim carrying a numbered citation you can open and read in full.

## Running it

```sh
npm install
npm run dev
```

The app runs against MSW mocks in development, so it works with no backend. Ask about
**deposit**, **pets**, or **revenue** for scripted answers; **parking** reaches the
no-answer state and **fail** reaches the error state.

| Script              | What it does                                                    |
| ------------------- | --------------------------------------------------------------- |
| `npm run dev`       | Vite dev server, MSW mocks on                                   |
| `npm run build`     | Typecheck and production build (MSW is dropped from the bundle) |
| `npm test`          | Vitest, including the token contrast suite                      |
| `npm run lint`      | ESLint, including the design-token rules                        |
| `npm run typecheck` | `tsc` only                                                      |

## Pointing it at a real service

Two files, no component changes:

- `src/lib/api/types.ts` — the contract. Written ahead of the real service, so these
  shapes are the thing to reconcile first.
- `src/lib/api/client.ts` — the fetch/XHR/SSE layer. `/ask` expects
  `text/event-stream` with one JSON `AskEvent` per `data:` line.

Then set `VITE_USE_MOCKS=false` and `VITE_API_PROXY` (see `.env.example`).

## Layout

```
src/
  components/
    AppShell.tsx          three columns on lg+, stacked with a bottom sheet below
    documents/            the 280px column: list, statuses, upload
    conversation/         the reading column: turns, answers, citations, composer
    source/               the 360px column: filename, page, highlighted passage
    primitives/           styled wrappers over Radix
  lib/api/                the contract and the client
  store/                  Zustand: UI state, uploads, the conversation
  mocks/                  MSW handlers, fixtures, scripted answers
  test/                   setup, helpers, contrast and flow suites
```

`src/styles/tokens.css` is the single source of colour. See `CLAUDE.md` for the design
rules and the deviations from the original brief.
