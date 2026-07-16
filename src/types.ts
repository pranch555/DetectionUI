/* Shared data model. Field names mirror the planned FastAPI schema so the
   mock layer can be swapped for real endpoints without touching views. */

export type LineId = "ritz_crackers" | "oreo_cookies" | "chips_ahoy_packaging";
export type Verdict = "pass" | "reject";
export type LineStatus = "running" | "paused" | "fault";
export type VlmReportStatus = "pending" | "ready" | "skipped";
export type DeviceId = "modalix" | "jetson";
export type DeviceStatus = "online" | "degraded" | "offline" | "standby";
export type ViewId = "live" | "events" | "analytics" | "health" | "settings";

/* chips_ahoy_packaging: classes of the RF-DETR "all" model in chipsahoyPKG
   (trained on uncropped images from all three rig cameras) */
export type PackagingDefect =
  | "cut"
  | "scuff"
  | "crush"
  | "open_flap";

export type CookieDefect =
  | "burnt"
  | "color_deviation"
  | "diameter_out_of_spec"
  | "broken"
  | "half_cookie"
  /* oreo_cookies: the YOLO classifier only distinguishes good vs damaged */
  | "damaged";

export type DefectClass = PackagingDefect | CookieDefect;

export interface Detection {
  class: DefectClass;
  confidence: number;
  /* normalized [x, y, w, h], fractions of the frame */
  bbox: [number, number, number, number];
  measurements?: { diameter_mm?: number };
}

export interface InspectionEvent {
  id: string;
  /* epoch milliseconds */
  timestamp: number;
  line: LineId;
  verdict: Verdict;
  anomaly_score: number;
  detections: Detection[];
  /* mock layer uses mock:// urls; views render synthetic captures for those */
  image_url: string;
  heatmap_url: string;
  vlm_report: string | null;
  vlm_report_status: VlmReportStatus;
}

export interface StageLatency {
  efficientad: number; /* ms */
  yolo: number; /* ms */
  vlm: number; /* ms, seconds-scale values expected */
}

export interface DeviceHealth {
  device: DeviceId;
  status: DeviceStatus;
  fps: number;
  temp_c: number;
  mem_used_mb: number;
  mem_total_mb: number;
  stage_latency_ms: StageLatency;
  model_versions: { efficientad: string; yolo: string; vlm: string };
}

export interface ShiftCounters {
  inspected: number;
  passed: number;
  rejected: number;
  /* epoch ms when the current shift began */
  shift_start: number;
}

export interface Connections {
  edge: boolean;
  ur5e: boolean;
}

/* ---- analytics payloads (already windowed and bucketed by the service) ---- */

export type AnalyticsWindow = "1h" | "shift" | "24h" | "7d";

export interface RatePoint {
  t: number;
  /* rejects per hundred inspected, 0..100 */
  rate: number;
}

export interface ThroughputPoint {
  t: number;
  /* items per minute */
  ipm: number;
}

export interface ClassCount {
  class: DefectClass;
  count: number;
}

export interface HistBin {
  /* inclusive lower edge of the anomaly score bin */
  x0: number;
  x1: number;
  count: number;
}

export interface AnalyticsBundle {
  line: LineId;
  window: AnalyticsWindow;
  defectRate: RatePoint[];
  throughput: ThroughputPoint[];
  classDist: ClassCount[];
  scoreHist: HistBin[];
  threshold: number;
  totals: { inspected: number; rejected: number };
}

/* ---- event query ---- */

export interface EventQuery {
  line?: LineId;
  verdict?: Verdict;
  classes?: DefectClass[];
  minConfidence?: number;
  from?: number;
  to?: number;
  limit?: number;
  offset?: number;
}

export interface EventPage {
  events: InspectionEvent[];
  total: number;
}

/* ---- constants shared by views ---- */

export const LINES: LineId[] = [
  "ritz_crackers",
  "oreo_cookies",
  "chips_ahoy_packaging",
];

export const LINE_LABELS: Record<LineId, string> = {
  ritz_crackers: "Ritz Crackers",
  oreo_cookies: "Oreo Cookies",
  chips_ahoy_packaging: "Chips Ahoy Packaging",
};

export const LINE_SHORT: Record<LineId, string> = {
  ritz_crackers: "RITZ CRACKERS",
  oreo_cookies: "OREO COOKIES",
  chips_ahoy_packaging: "CHIPS PKG",
};

export const DEFECT_CLASSES: Record<LineId, DefectClass[]> = {
  ritz_crackers: [
    "burnt",
    "color_deviation",
    "diameter_out_of_spec",
    "broken",
    "half_cookie",
  ],
  oreo_cookies: ["damaged"],
  chips_ahoy_packaging: ["cut", "scuff", "crush", "open_flap"],
};

export const DEFECT_LABELS: Record<DefectClass, string> = {
  cut: "Cut",
  scuff: "Scuff",
  crush: "Crush",
  open_flap: "Open flap",
  burnt: "Burnt",
  color_deviation: "Color deviation",
  diameter_out_of_spec: "Diameter out of spec",
  broken: "Broken",
  half_cookie: "Half cracker",
  damaged: "Damaged",
};

/* fixed categorical slot per class, same order as the analytics legend */
export const DEFECT_COLORS: Record<DefectClass, string> = {
  cut: "var(--color-cat1)",
  scuff: "var(--color-cat2)",
  crush: "var(--color-cat3)",
  open_flap: "var(--color-cat4)",
  burnt: "var(--color-cat1)",
  color_deviation: "var(--color-cat2)",
  diameter_out_of_spec: "var(--color-cat3)",
  broken: "var(--color-cat4)",
  half_cookie: "var(--color-cat5)",
  damaged: "var(--color-cat1)",
};

export const LINE_COLORS: Record<LineId, string> = {
  ritz_crackers: "var(--color-oreo)",
  oreo_cookies: "var(--color-oreo)",
  chips_ahoy_packaging: "var(--color-chips)",
};

/* combined per-frame latency budget for the on-path stages, ms.
   Sized to the tray-inspection demo (RF-DETR fp16 runs ~55 ms/frame on the
   edge GPU); tighten this when a moving belt sets a real cycle time. */
export const LATENCY_BUDGET_MS = 120;
export const TEMP_LIMIT_C = 80;
export const FPS_FLOOR = 25;

/* nominal Ritz cracker diameter and tolerance, mm */
export const DIAMETER_NOMINAL_MM = 46;
export const DIAMETER_TOL_MM = 3;
