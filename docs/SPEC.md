# Vision QC Dashboard - build spec and conventions

Web dashboard for an AI visual inspection pipeline on Mondelez production
lines. Two lines share one pipeline: Ritz packaging checks (wrapper
and barcode damage) and Ritz cracker quality (burnt, color, diameter,
broken). Three stages: EfficientAD anomaly detection (on path, drives
pass or reject), YOLO defect localization, and Qwen3-VL plain language
reports (async, off path, arrives seconds later). Backend will be FastAPI
plus WebSocket; today everything runs against a mock layer behind a clean
service boundary.

## Architecture, already built (do not reimplement)

- `src/types.ts` - full data model, defect classes, labels, colors, limits.
- `src/mock/` - seeded 24h event history, 7d aggregates, live simulator.
- `src/services/socket.ts` - `getSocket()`, live stream boundary.
- `src/services/api.ts` - request boundary: `fetchEvents`, `fetchAnalytics`,
  `fetchHealth`, `fetchSettings`, `updateThreshold`, `eventsToCsv`.
- `src/store/useAppStore.ts` - zustand store, already boots the socket.
  Selected `line`, `recentEvents` (newest first, live), `counters`,
  `lineStates`, `health`, `connections`, `thresholds`, `overlays`, `alerts`.
- `src/components/ui.tsx` - Panel, StatTile, StatusPill, VerdictBadge,
  LineBadge, Button, Toggle, Segmented, EmptyState.
- `src/components/CookieSnapshot.tsx` - synthetic camera capture for any
  event (`heatmap` and `boxes` props toggle overlays). Use it wherever the
  spec asks for a thumbnail, full capture or heatmap image.
- `src/components/PulseStrip.tsx`, `src/components/chrome.tsx` - app shell.

Views live in `src/views/<Name>.tsx`, default export, already routed.

## Design system, non negotiable

Direction: LTTS control room. Deep navy surfaces in the official LTTS
brand blue lineage (#004B88, sampled from the media-kit logo at
ltts.com/media-kit; the white regular logo sits on `brand` surfaces),
cool white ink, color only ever carries meaning.
Industrial and utilitarian, readable from across a factory floor, and
impressive to executives at a glance.

- Tokens in `src/index.css` via Tailwind v4 `@theme`. Use utility classes:
  `bg-bg bg-surface bg-raised bg-overlay`, `text-ink text-ink2 text-mute
  text-faint`, `border-hairline border-hairline2`, status `good warn
  serious critical`, lines `oreo chips`, chart slots `cat1..cat5`.
- Type roles: `font-display` (Archivo, uppercase tracked labels and
  headings), `font-body` (IBM Plex Sans), `font-mono` plus `tnum` class
  for every number that updates or aligns.
- Panel titles use the `eyebrow` class (already applied by Panel).
- Color discipline: status colors mean state, line colors mean production
  line, cat colors mean defect class. Never use them decoratively. Neutral
  chrome everywhere else.
- Numbers that change wear `tnum`. Big operator numbers are large and
  high contrast (wall monitor at distance).
- Buttons and controls come from `ui.tsx`; do not invent new button styles.
- Charts (Recharts): recessive grid (hairline, no vertical gridlines),
  thin marks, 2px lines, no legend for a single series, legend plus direct
  labels for multiple series, tooltips on a raised surface with mono
  numbers. Chart text wears text tokens, never the series color.
- Respect `prefers-reduced-motion` for any animation you add.

## Hard rules

- TypeScript strict, no `any` unless unavoidable.
- ABSOLUTELY NO em dashes or en dashes anywhere: not in code comments, not
  in UI copy, not in docs. Use hyphens or restructure the sentence.
- UI copy: sentence case, plain verbs, active voice, specific. Errors say
  what went wrong and what to do next. Empty states invite an action.
- All data access through `src/services/`; views never import `src/mock/`.
- Keep every number formatted through `src/lib/format.ts`.

## Backend swap plan (for reference)

`VITE_USE_MOCK=0` plus `VITE_API_BASE` and `VITE_WS_URL` point the same
service functions at FastAPI routes listed in `src/services/api.ts`.
