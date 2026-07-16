# Vision QC - LTTS inspection dashboard (Mondelez QC pipeline)

Operator and engineer dashboard for the AI visual inspection pipeline
(EfficientAD anomaly detection, YOLO defect localization, Qwen3-VL defect
reports) covering two lines: Ritz packaging checks and Ritz cracker
quality at the oven exit.

The UI runs fully against a built-in mock data layer today: a seeded 24 hour
event history, 7 days of aggregates, and a live simulator that streams
inspection events, telemetry, faults and late-arriving VLM reports through
the same interfaces the real backend will use.

## Run

```bash
npm install
npm run dev        # UI on http://localhost:5174, mock data
npm run build      # production bundle in dist/
npm run typecheck  # tsc only
```

With no `.env` present the UI runs entirely on the mock layer — no
backend needed.

Keyboard: 1 Live line, 2 Event log, 3 Analytics, 4 System health, 5 Settings.

## Swap in the real backend

All data access goes through two modules:

- `src/services/api.ts` - request/response. Each exported function maps to
  one FastAPI route (listed in a comment at the top of the file).
- `src/services/socket.ts` - live stream. Expects websocket frames shaped
  `{ "type": <event>, "payload": <data> }`.

Set env vars (see `.env.example`):

```bash
VITE_USE_MOCK=0
VITE_API_BASE=http://<edge-ip>:8000
VITE_WS_URL=ws://<edge-ip>:8000/ws
```

Views never import the mock layer, so no view code changes when the
backend lands. Captures: the mock sets `image_url` to `mock://capture/<id>`
and views render a synthetic SVG frame; when real capture urls arrive,
replace `CookieSnapshot` usages with `<img>` (single component swap).

Note: with `VITE_USE_MOCK=0` the websocket goes live but the functions in
`src/services/api.ts` still serve mock history until the REST routes exist;
implement them one route at a time inside that file.

## Live camera and live inference

The live view's picture and its verdicts are independent:

- **Picture**: Settings > Live feed source. `Synthetic` renders the demo
  scene, `Webcam` uses a camera attached to this machine (browser asks for
  permission), `Edge stream` renders an MJPEG url (defaults to
  `VITE_STREAM_URL`). Keep the stream at the camera's 4:3 aspect so the
  overlay boxes line up.
- **Verdicts and overlays**: whatever arrives on the event stream. Today
  that is the simulator. To drive it from your model, run a websocket that
  sends one frame per inspected item and start the UI with
  `VITE_USE_MOCK=0` and `VITE_WS_URL` pointing at it:

```python
# minimal FastAPI emitter your inference loop can call
import json
from fastapi import FastAPI, WebSocket

app = FastAPI()
clients: set[WebSocket] = set()

@app.websocket("/ws")
async def ws(sock: WebSocket):
    await sock.accept()
    clients.add(sock)
    try:
        while True:
            await sock.receive_text()  # keepalive, ignored
    finally:
        clients.discard(sock)

async def emit_event(event: dict):
    """event matches InspectionEvent in src/types.ts:
    id, timestamp (epoch ms), line, verdict, anomaly_score,
    detections [{class, confidence, bbox [x,y,w,h] normalized}],
    image_url, heatmap_url, vlm_report, vlm_report_status"""
    frame = json.dumps({"type": "event", "payload": event})
    for c in list(clients):
        await c.send_text(frame)
```

The socket also understands `health`, `line_state`, `counters`,
`connections` and `vlm_report` frames; payload shapes are in
`src/services/socket.ts` and `src/types.ts`.

## Design

Dark, high contrast, industrial, themed to LTTS: the official brand blue
(#004B88) and white regular logo from the LTTS media kit
(ltts.com/media-kit), with deep navy surfaces in the same hue lineage and
cool white ink. Tokens live
in `src/index.css` (Tailwind v4 `@theme`); conventions in `docs/SPEC.md`.
Chart palette and status colors are CVD-validated against the panel
surface.
