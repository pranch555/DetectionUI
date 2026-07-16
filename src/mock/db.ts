import type {
  DefectClass,
  DeviceHealth,
  InspectionEvent,
  LineId,
  LineStatus,
  ShiftCounters,
} from "../types";
import { DEFECT_CLASSES, LINES } from "../types";
import { mulberry32, weighted } from "../lib/rng";
import { makeEvent } from "./events";

/* Aggregate bucket used for analytics. Minute resolution for the last 24h,
   hour resolution for the trailing 7 days. */
export interface Bucket {
  t: number;
  inspected: number;
  rejected: number;
  byClass: Partial<Record<DefectClass, number>>;
  /* 20 anomaly score bins, 0.05 wide */
  hist: number[];
}

export const HIST_BINS = 20;

export interface MockDb {
  events: InspectionEvent[]; /* newest first */
  minutes: Record<LineId, Bucket[]>; /* oldest first, last 24h + live */
  hours: Record<LineId, Bucket[]>; /* oldest first, trailing 7d */
  counters: Record<LineId, ShiftCounters>;
  thresholds: Record<LineId, number>;
  lineStates: Record<LineId, LineStatus>;
  health: DeviceHealth[];
  connections: { edge: boolean; ur5e: boolean };
}

export const BASE_IPM: Record<LineId, number> = {
  ritz_crackers: 57,
  oreo_cookies: 57,
  chips_ahoy_packaging: 64,
};

export const BASE_REJECT_RATE: Record<LineId, number> = {
  ritz_crackers: 0.058,
  oreo_cookies: 0.058,
  chips_ahoy_packaging: 0.043,
};

const CLASS_SPLIT: Record<LineId, [DefectClass, number][]> = {
  ritz_crackers: [
    ["burnt", 24],
    ["color_deviation", 22],
    ["broken", 22],
    ["diameter_out_of_spec", 18],
    ["half_cookie", 14],
  ],
  oreo_cookies: [["damaged", 100]],
  chips_ahoy_packaging: [
    ["cut", 30],
    ["crush", 28],
    ["scuff", 26],
    ["open_flap", 16],
  ],
};

export function shiftStart(now: number): number {
  /* 8 hour shifts starting 06:00, 14:00, 22:00 local */
  const d = new Date(now);
  const h = d.getHours();
  const startHour = h >= 22 ? 22 : h >= 14 ? 14 : h >= 6 ? 6 : 22;
  const s = new Date(d);
  s.setHours(startHour, 0, 0, 0);
  if (startHour === 22 && h < 6) s.setDate(s.getDate() - 1);
  return s.getTime();
}

function emptyBucket(t: number): Bucket {
  return {
    t,
    inspected: 0,
    rejected: 0,
    byClass: {},
    hist: new Array(HIST_BINS).fill(0),
  };
}

export function histIndex(score: number): number {
  return Math.max(0, Math.min(HIST_BINS - 1, Math.floor(score * HIST_BINS)));
}

/* Distribute n pass scores across the low bins with a fixed shape, and n
   reject scores across the high bins, without generating n samples. */
function addToHist(
  hist: number[],
  passes: number,
  rejects: number,
  threshold: number,
) {
  const passShape = [0.06, 0.16, 0.24, 0.22, 0.15, 0.09, 0.05, 0.03];
  for (let i = 0; i < passShape.length; i++) {
    hist[i + 1] += passes * passShape[i];
  }
  const thrBin = histIndex(threshold);
  const span = HIST_BINS - thrBin - 1;
  for (let i = 0; i < span; i++) {
    const w = Math.exp(-i / 2.4);
    hist[thrBin + 1 + i] += rejects * w * 0.45;
  }
}

/* Rate multiplier that gives the history believable texture: slow drift plus
   one or two bad episodes per day where rejects spike. */
function rateTexture(rng: () => number, minuteOfDay: number, phase: number) {
  const drift = 1 + 0.25 * Math.sin((minuteOfDay / 720) * Math.PI * 2 + phase);
  const episode =
    minuteOfDay % 480 > 415 && minuteOfDay % 480 < 450 ? 2.6 : 1;
  return drift * episode * (0.85 + rng() * 0.3);
}

export function buildMockDb(now: number): MockDb {
  const rng = mulberry32(20260709);
  const thresholds: Record<LineId, number> = {
    ritz_crackers: 0.48,
    oreo_cookies: 0.48,
    chips_ahoy_packaging: 0.52,
  };

  const minutes = {} as Record<LineId, Bucket[]>;
  const hours = {} as Record<LineId, Bucket[]>;
  const events: InspectionEvent[] = [];

  const minuteMs = 60_000;
  const hourMs = 3_600_000;
  const curMinute = Math.floor(now / minuteMs) * minuteMs;
  const curHour = Math.floor(now / hourMs) * hourMs;

  for (const line of LINES) {
    const phase = line === "chips_ahoy_packaging" ? 0.4 : 2.1;
    const thr = thresholds[line];

    /* trailing 7 days of hourly buckets */
    const hrs: Bucket[] = [];
    for (let i = 168; i >= 1; i--) {
      const t = curHour - i * hourMs;
      const b = emptyBucket(t);
      const minuteOfDay = new Date(t).getHours() * 60;
      const mult = rateTexture(rng, minuteOfDay, phase);
      const running = rng() > 0.04; /* occasional down hour */
      const ipm = running ? BASE_IPM[line] * (0.9 + rng() * 0.2) : 0;
      b.inspected = Math.round(ipm * 60);
      b.rejected = Math.round(b.inspected * BASE_REJECT_RATE[line] * mult);
      for (let r = 0; r < b.rejected; r++) {
        const cls = weighted(rng, CLASS_SPLIT[line]);
        b.byClass[cls] = (b.byClass[cls] ?? 0) + 1;
      }
      addToHist(b.hist, b.inspected - b.rejected, b.rejected, thr);
      hrs.push(b);
    }
    hours[line] = hrs;

    /* last 24h of minute buckets, plus raw events */
    const mins: Bucket[] = [];
    for (let i = 1440; i >= 1; i--) {
      const t = curMinute - i * minuteMs;
      const b = emptyBucket(t);
      const d = new Date(t);
      const minuteOfDay = d.getHours() * 60 + d.getMinutes();
      const mult = rateTexture(rng, minuteOfDay, phase);
      const running = rng() > 0.008;
      const ipm = running ? BASE_IPM[line] * (0.88 + rng() * 0.24) : 0;
      b.inspected = Math.round(ipm);
      const expectedRejects = b.inspected * BASE_REJECT_RATE[line] * mult;
      b.rejected = Math.floor(expectedRejects + rng());

      /* every reject is a real flagged event */
      for (let r = 0; r < b.rejected; r++) {
        const ts = t + Math.floor(rng() * minuteMs);
        const ev = makeEvent(rng, line, ts, {
          verdict: "reject",
          threshold: thr,
          resolveVlm: true,
        });
        events.push(ev);
        const cls = ev.detections[0]?.class;
        if (cls) b.byClass[cls] = (b.byClass[cls] ?? 0) + 1;
      }
      /* plus sampled pass captures: roughly one a minute deep in history,
         live-stream cadence for the last half hour so a freshly opened UI
         sees the same mix the socket will deliver */
      if (running) {
        const samples = i <= 30 ? 11 + Math.floor(rng() * 5) : rng() < 0.85 ? 1 : 0;
        for (let s = 0; s < samples; s++) {
          const ts = t + Math.floor(rng() * minuteMs);
          events.push(
            makeEvent(rng, line, ts, { verdict: "pass", threshold: thr }),
          );
        }
      }
      addToHist(b.hist, b.inspected - b.rejected, b.rejected, thr);
      mins.push(b);
    }
    /* open live bucket for the current minute */
    mins.push(emptyBucket(curMinute));
    minutes[line] = mins;
  }

  events.sort((a, b) => b.timestamp - a.timestamp);

  /* seed shift counters from the minute buckets */
  const sStart = shiftStart(now);
  const counters = {} as Record<LineId, ShiftCounters>;
  for (const line of LINES) {
    let inspected = 0;
    let rejected = 0;
    for (const b of minutes[line]) {
      if (b.t >= sStart) {
        inspected += b.inspected;
        rejected += b.rejected;
      }
    }
    counters[line] = {
      inspected,
      passed: inspected - rejected,
      rejected,
      shift_start: sStart,
    };
  }

  const health: DeviceHealth[] = [
    {
      device: "modalix",
      status: "online",
      fps: 30,
      temp_c: 58.4,
      mem_used_mb: 6350,
      mem_total_mb: 16384,
      stage_latency_ms: { efficientad: 9.8, yolo: 21.5, vlm: 3400 },
      model_versions: {
        efficientad: "effad-s v2.4.1",
        yolo: "yolo11m-qc v1.7.0",
        vlm: "qwen3-vl-8b a16w4",
      },
    },
    {
      device: "jetson",
      status: "standby",
      fps: 0,
      temp_c: 41.2,
      mem_used_mb: 1820,
      mem_total_mb: 8192,
      stage_latency_ms: { efficientad: 0, yolo: 0, vlm: 0 },
      model_versions: {
        efficientad: "effad-s v2.4.1",
        yolo: "yolo11m-qc v1.7.0",
        vlm: "qwen3-vl-8b a16w4",
      },
    },
  ];

  return {
    events,
    minutes,
    hours,
    counters,
    thresholds,
    lineStates: {
      ritz_crackers: "running",
      oreo_cookies: "running",
      chips_ahoy_packaging: "running",
    },
    health,
    connections: { edge: true, ur5e: true },
  };
}

/* module singleton so the socket and the api read the same world */
let db: MockDb | null = null;
export function getMockDb(): MockDb {
  if (!db) db = buildMockDb(Date.now());
  return db;
}

export { DEFECT_CLASSES };
