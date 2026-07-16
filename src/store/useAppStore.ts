import { create } from "zustand";
import type {
  Connections,
  DeviceHealth,
  InspectionEvent,
  LineId,
  LineStatus,
  ShiftCounters,
  ViewId,
} from "../types";
import { FPS_FLOOR, LATENCY_BUDGET_MS, LINE_LABELS, TEMP_LIMIT_C } from "../types";
import { getSocket } from "../services/socket";
import {
  fetchEvents,
  fetchSettings,
  setActiveLine,
  updateThreshold,
} from "../services/api";

export interface Alert {
  id: string;
  severity: "warn" | "critical";
  message: string;
}

/* what the live view renders: the synthetic demo scene, a webcam attached
   to this machine, or an MJPEG stream served by the edge device */
export type FeedSource = "mock" | "webcam" | "stream";

export interface FeedConfig {
  source: FeedSource;
  streamUrl: string;
}

const FEED_KEY = "vision-qc.feed";
const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? "1") !== "0";

function loadFeed(): FeedConfig {
  /* against the real backend, default the live picture to its MJPEG stream
     (the backend owns the shared top-down camera, so the browser webcam
     source would fight it for the device) */
  const fallback: FeedConfig = {
    source: USE_MOCK ? "mock" : "stream",
    streamUrl:
      import.meta.env.VITE_STREAM_URL ?? "http://localhost:8000/stream",
  };
  try {
    const raw = localStorage.getItem(FEED_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<FeedConfig>;
    const source =
      parsed.source === "webcam" || parsed.source === "stream"
        ? parsed.source
        : "mock";
    return {
      /* a persisted "webcam" choice from an earlier session would steal the
         backend's camera and blank both views - coerce it to the stream */
      source: !USE_MOCK && source === "webcam" ? "stream" : source,
      streamUrl:
        typeof parsed.streamUrl === "string" && parsed.streamUrl.length > 0
          ? parsed.streamUrl
          : fallback.streamUrl,
    };
  } catch {
    return fallback;
  }
}

function saveFeed(feed: FeedConfig) {
  try {
    localStorage.setItem(FEED_KEY, JSON.stringify(feed));
  } catch {
    /* private mode, ignore */
  }
}

interface AppState {
  view: ViewId;
  setView: (v: ViewId) => void;

  line: LineId;
  setLine: (l: LineId) => void;

  lineStates: Record<LineId, LineStatus>;
  counters: Record<LineId, ShiftCounters>;
  health: DeviceHealth[];
  connections: Connections;

  /* newest first, both lines, capped; live views subscribe to this */
  recentEvents: InspectionEvent[];

  thresholds: Record<LineId, number>;
  applyThreshold: (line: LineId, value: number) => Promise<void>;

  overlays: { heatmap: boolean; boxes: boolean };
  setOverlay: (k: "heatmap" | "boxes", on: boolean) => void;

  feed: FeedConfig;
  setFeedSource: (source: FeedSource) => void;
  setStreamUrl: (streamUrl: string) => void;

  alerts: Alert[];

  booted: boolean;
  boot: () => void;
}

const EMPTY_COUNTERS: ShiftCounters = {
  inspected: 0,
  passed: 0,
  rejected: 0,
  shift_start: Date.now(),
};

function computeAlerts(
  health: DeviceHealth[],
  lineStates: Record<LineId, LineStatus>,
  connections: Connections,
): Alert[] {
  const alerts: Alert[] = [];
  const edge = health.find((h) => h.device === "modalix");
  if (!connections.edge) {
    alerts.push({
      id: "edge_down",
      severity: "critical",
      message: "Edge device unreachable. Live inspection stream is stale.",
    });
  }
  if (edge && connections.edge) {
    const onPath = edge.stage_latency_ms.efficientad + edge.stage_latency_ms.yolo;
    if (onPath > LATENCY_BUDGET_MS) {
      alerts.push({
        id: "latency_budget",
        severity: "critical",
        message: `On path latency ${onPath.toFixed(0)} ms exceeds the ${LATENCY_BUDGET_MS} ms line speed budget.`,
      });
    }
    if (edge.temp_c > TEMP_LIMIT_C) {
      alerts.push({
        id: "temp",
        severity: "critical",
        message: `Device temperature ${edge.temp_c.toFixed(1)} C is above the ${TEMP_LIMIT_C} C limit.`,
      });
    }
    if (edge.fps > 0 && edge.fps < FPS_FLOOR) {
      alerts.push({
        id: "fps",
        severity: "warn",
        message: `Camera pipeline running at ${edge.fps.toFixed(1)} fps, below the ${FPS_FLOOR} fps floor.`,
      });
    }
    if (edge.stage_latency_ms.vlm > 10000) {
      alerts.push({
        id: "vlm_backlog",
        severity: "warn",
        message: "VLM report queue is backed up. Defect reports will arrive late.",
      });
    }
  }
  if (!connections.ur5e) {
    alerts.push({
      id: "arm_down",
      severity: "warn",
      message: "UR5e reject arm connection lost. Rejects divert to the manual chute.",
    });
  }
  for (const [line, st] of Object.entries(lineStates)) {
    if (st === "fault") {
      alerts.push({
        id: `fault_${line}`,
        severity: "critical",
        message: `${LINE_LABELS[line as LineId]} line is in FAULT. Conveyor stopped.`,
      });
    }
  }
  return alerts;
}

export const useAppStore = create<AppState>((set, get) => ({
  view: "live",
  setView: (view) => set({ view }),

  line: "ritz_crackers",
  setLine: (line) => {
    set({ line });
    /* switch the backend's shared camera to this product's model */
    void setActiveLine(line);
  },

  lineStates: {
    ritz_crackers: "running",
    oreo_cookies: "running",
    chips_ahoy_packaging: "running",
  },
  counters: {
    ritz_crackers: EMPTY_COUNTERS,
    oreo_cookies: EMPTY_COUNTERS,
    chips_ahoy_packaging: EMPTY_COUNTERS,
  },
  health: [],
  connections: { edge: true, ur5e: true },
  recentEvents: [],

  thresholds: {
    ritz_crackers: 0.48,
    oreo_cookies: 0.48,
    chips_ahoy_packaging: 0.52,
  },
  applyThreshold: async (line, value) => {
    await updateThreshold(line, value);
    set((s) => ({ thresholds: { ...s.thresholds, [line]: value } }));
  },

  overlays: { heatmap: true, boxes: true },
  setOverlay: (k, on) =>
    set((s) => ({ overlays: { ...s.overlays, [k]: on } })),

  feed: loadFeed(),
  setFeedSource: (source) =>
    set((s) => {
      const feed = { ...s.feed, source };
      saveFeed(feed);
      return { feed };
    }),
  setStreamUrl: (streamUrl) =>
    set((s) => {
      const feed = { ...s.feed, streamUrl };
      saveFeed(feed);
      return { feed };
    }),

  alerts: [],

  booted: false,
  boot: () => {
    if (get().booted) return;
    set({ booted: true });

    /* make the backend's active model agree with the line we open on, so a
       page reload never leaves the camera on the previously selected product */
    void setActiveLine(get().line);

    /* merge, never replace: the backend only reports the lines it actually
       inspects (today just ritz_crackers), so keep the seeded defaults for the
       other lines instead of dropping their keys */
    void fetchSettings().then(({ thresholds }) =>
      set((s) => ({ thresholds: { ...s.thresholds, ...thresholds } })),
    );

    /* seed the live buffer with recent history so the pulse strip and the
       reject rails are full the moment the app opens */
    void fetchEvents({ limit: 400 }).then(({ events }) =>
      set((s) => {
        const seen = new Set(s.recentEvents.map((e) => e.id));
        const merged = [
          ...s.recentEvents,
          ...events.filter((e) => !seen.has(e.id)),
        ]
          .sort((a, b) => b.timestamp - a.timestamp)
          .slice(0, 400);
        return { recentEvents: merged };
      }),
    );

    const socket = getSocket();
    socket.on("event", (ev) =>
      set((s) => ({
        recentEvents: [ev, ...s.recentEvents].slice(0, 400),
      })),
    );
    socket.on("vlm_report", ({ id, report, status }) =>
      set((s) => ({
        recentEvents: s.recentEvents.map((e) =>
          e.id === id
            ? { ...e, vlm_report: report, vlm_report_status: status }
            : e,
        ),
      })),
    );
    socket.on("counters", (counters) =>
      set((s) => ({ counters: { ...s.counters, ...counters } })),
    ),
    socket.on("health", (health) =>
      set((s) => ({
        health,
        alerts: computeAlerts(health, s.lineStates, s.connections),
      })),
    );
    socket.on("line_state", (lineStates) =>
      set((s) => {
        const merged = { ...s.lineStates, ...lineStates };
        return {
          lineStates: merged,
          alerts: computeAlerts(s.health, merged, s.connections),
        };
      }),
    );
    socket.on("connections", (connections) =>
      set((s) => ({
        connections,
        alerts: computeAlerts(s.health, s.lineStates, connections),
      })),
    );
    socket.connect();
  },
}));
