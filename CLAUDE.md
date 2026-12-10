# doc_system

A document Q&A reading tool. Documents and answers are the hero; the chrome stays quiet.
It should feel like Readwise Reader, Linear, or Stripe docs — not a chatbot demo.

## Stack

- Vite + React 18 + TypeScript (strict)
- TanStack Query for server state, Zustand for UI state
- Tailwind CSS, configured ONLY with the design tokens below (no default palette in use)
- Radix UI primitives for dialog, tooltip, checkbox, dropdown (unstyled, we style them)
- Lucide icons, 16px, used sparingly
- Vitest + React Testing Library, MSW for API mocking
- ESLint + Prettier

**Ask before adding any dependency not listed here. No shadcn/ui, no component kits.**

## Design tokens

Define as CSS variables, map them in `tailwind.config`. Light mode first, dark mode after.

| Role                  | Value                   |
| --------------------- | ----------------------- |
| Background (paper)    | `#FAF9F7`               |
| Panels                | `#FFFFFF`               |
| Borders               | `#E7E5E0`               |
| Text — ink            | `#1C1B19`               |
| Text — secondary      | `#6B6862`               |
| Text — muted          | `#9A968F`               |
| Accent (the only one) | `#2F4B7C` deep ink blue |

The accent is used for focus rings, selection, citation chips, and the primary button —
nothing else. Status colours are muted green / amber / red, and appear only on small
badges and dots, never on large areas.

### Type

- `IBM Plex Sans` — UI
- `Source Serif 4` — answer text and passages
- `IBM Plex Mono` — page numbers and file metadata
- Base 15px; answer text 16px / 1.65

### Space, shape, motion

- Spacing on a 4px scale
- Radius 6px maximum
- 1px borders instead of shadows (one soft shadow allowed, popovers only)
- Motion 120–180ms ease-out, opacity and transform only, respect `prefers-reduced-motion`

## Layout and patterns

- Three columns: documents (280px), conversation (flexible, max 720px reading width),
  source panel (360px, slides in). Stacked on mobile with the source panel as a bottom sheet.
- Answers are NOT chat bubbles. Each turn reads like a document: the question as a short
  sans heading, the answer below in serif, citations as small numbered chips in the accent
  colour. No avatars, no "AI" labels.
- Source panel: filename and page in mono, cited passage in serif with the matched sentence
  highlighted in a pale accent tint.
- Document list: filename, page count, a status dot and a word ("Indexing", "Ready",
  "Failed"); image warning as one line of muted text, not a banner.
- Upload: a quiet dashed drop zone that also works as a button; progress shown inline.
- Microcopy is plain and specific: "No answer in the selected documents", not
  "Oops! Something went wrong".

## Never use

Gradients, glassmorphism, glows, emojis, sparkle or robot icons, `rounded-2xl` cards,
drop shadows on cards, purple, centred hero headings, placeholder lorem ipsum, more than
one accent colour, or toasts for things that can be shown inline.

## Every state needs a design

empty (first run) · loading · indexing · streaming · error · not found · low confidence

Keyboard accessible throughout, visible focus rings in the accent, `aria-live` on the
streaming answer, contrast at least WCAG AA.

## Decisions and deviations

**`muted` is `#767269`, not `#9A968F`.** The brief named `#9A968F` as a text colour and
also required WCAG AA. Those conflict: `#9A968F` on the paper background is 2.80:1, well
under the 4.5:1 AA needs for body text, and the brief uses muted text to carry real
information (page counts, the image-only-pages caveat). So `--muted` is darkened to
`#767269` (4.56:1 on paper, 4.79:1 on panels) and the original value lives on as
`--faint`, for decoration only — dot rings, dividers, disabled glyphs — where WCAG does
not apply. If you would rather have the exact hex than the contrast, change it in
`src/styles/tokens.css` and delete the corresponding case from
`src/test/tokens.contrast.test.ts`.

**`--border-field` (`#948F86`) sits alongside `--border`.** 1px quiet borders are the
house style, but `#E7E5E0` is 1.20:1 against paper — invisible to WCAG 1.4.11. Controls
whose outline is what identifies them (the composer, checkboxes) use `--border-field` at
3:1; panel edges and separators keep the quiet `--border`, since they are decorative and
every control is also identified by its own label.

**Contrast is tested, not asserted.** `src/test/tokens.contrast.test.ts` parses
`tokens.css` and fails the suite if any token pair drops below AA. Change a colour and
the test tells you.

**Tailwind's theme is replaced, not extended.** No default palette, radius capped at 6px,
one shadow. `rounded-2xl` and `shadow-lg` do not exist as classes, and an ESLint
`no-restricted-syntax` rule rejects raw hex/`rgb()` literals in components. The "never
use" list is enforced by the toolchain rather than by memory.
