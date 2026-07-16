import type {
  AnalyticsBundle,
  AnalyticsWindow,
  ClassCount,
  DefectClass,
  DeviceHealth,
  EventPage,
  EventQuery,
  HistBin,
  InspectionEvent,
  LineId,
  LineStatus,
  RatePoint,
  ShiftCounters,
  ThroughputPoint,
} from "../types";
import { getMockDb, HIST_BINS, shiftStart } from "../mock/db";
import type { Bucket } from "../mock/db";

/* The single request/response boundary. Every view reads data through these
   functions only. With VITE_USE_MOCK=0 each function calls its FastAPI route
   (served by ritzModel/server.py); otherwise the mock body answers:

     GET  /api/events            fetchEvents
     GET  /api/events/:id        fetchEvent
     GET  /api/health            fetchHealth
     GET  /api/lines/state       fetchLineStates
     GET  /api/counters          fetchCounters
     GET  /api/analytics         fetchAnalytics
     GET  /api/settings          fetchSettings
     PUT  /api/settings/threshold  updateThreshold
*/

export const API_BASE: string =
  import.meta.env.VITE_API_BASE ?? "http://192.168.1.60:8000";

const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? "1") !== "0";

async function apiGet<T>(
  path: string,
  params: Record<string, string | number | undefined> = {},
): Promise<T> {
  const url = new URL(path, API_BASE);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${path} failed: ${res.status}`);
  return (await res.json()) as T;
}

const latency = () => new Promise((r) => setTimeout(r, 60 + Math.random() * 120));

export async function fetchEvents(q: EventQuery = {}): Promise<EventPage> {
  if (!USE_MOCK) {
    return apiGet<EventPage>("/api/events", {
      line: q.line,
      verdict: q.verdict,
      classes: q.classes?.length ? q.classes.join(",") : undefined,
      min_confidence: q.minConfidence,
      from: q.from,
      to: q.to,
      limit: q.limit,
      offset: q.offset,
    });
  }
  await latency();
  const db = getMockDb();
  let rows = db.events;
  if (q.line) rows = rows.filter((e) => e.line === q.line);
  if (q.verdict) rows = rows.filter((e) => e.verdict === q.verdict);
  if (q.from != null) rows = rows.filter((e) => e.timestamp >= q.from!);
  if (q.to != null) rows = rows.filter((e) => e.timestamp <= q.to!);
  if (q.classes && q.classes.length > 0) {
    const set = new Set(q.classes);
    rows = rows.filter((e) => e.detections.some((d) => set.has(d.class)));
  }
  if (q.minConfidence != null) {
    rows = rows.filter(
      (e) =>
        e.detections.length === 0 ||
        e.detections.some((d) => d.confidence >= q.minConfidence!),
    );
  }
  const total = rows.length;
  const offset = q.offset ?? 0;
  const limit = q.limit ?? 50;
  return { events: rows.slice(offset, offset + limit), total };
}

export async function fetchEvent(id: string): Promise<InspectionEvent | null> {
  if (!USE_MOCK) {
    try {
      return await apiGet<InspectionEvent>(`/api/events/${id}`);
    } catch {
      return null;
    }
  }
  await latency();
  return getMockDb().events.find((e) => e.id === id) ?? null;
}

export async function fetchHealth(): Promise<DeviceHealth[]> {
  if (!USE_MOCK) return apiGet<DeviceHealth[]>("/api/health");
  await latency();
  return getMockDb().health.map((h) => ({ ...h }));
}

export async function fetchLineStates(): Promise<Record<LineId, LineStatus>> {
  if (!USE_MOCK) return apiGet<Record<LineId, LineStatus>>("/api/lines/state");
  await latency();
  return { ...getMockDb().lineStates };
}

export async function fetchCounters(): Promise<Record<LineId, ShiftCounters>> {
  if (!USE_MOCK) return apiGet<Record<LineId, ShiftCounters>>("/api/counters");
  await latency();
  return { ...getMockDb().counters };
}

export async function fetchSettings(): Promise<{
  thresholds: Record<LineId, number>;
}> {
  if (!USE_MOCK) {
    return apiGet<{ thresholds: Record<LineId, number> }>("/api/settings");
  }
  await latency();
  return { thresholds: { ...getMockDb().thresholds } };
}

export async function updateThreshold(
  line: LineId,
  value: number,
): Promise<{ ok: true; line: LineId; value: number }> {
  if (!USE_MOCK) {
    const res = await fetch(new URL("/api/settings/threshold", API_BASE), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ line, value }),
    });
    if (!res.ok) throw new Error(`threshold update failed: ${res.status}`);
    return { ok: true, line, value };
  }
  await latency();
  getMockDb().thresholds[line] = value;
  return { ok: true, line, value };
}

/* Tell the backend which line the shared camera should inspect, so it swaps
   to that product's model (both are loaded, so this is instant). No-op in
   mock mode, where every line is simulated at once. */
export async function setActiveLine(line: LineId): Promise<void> {
  if (USE_MOCK) return;
  try {
    await fetch(new URL("/api/lines/active", API_BASE), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ line }),
    });
  } catch {
    /* backend not reachable; the UI still switches views locally */
  }
}

/* ---- analytics ---- */

function windowBuckets(line: LineId, window: AnalyticsWindow, now: number): Bucket[] {
  const db = getMockDb();
  if (window === "7d") return db.hours[line];
  const from =
    window === "1h"
      ? now - 3_600_000
      : window === "24h"
        ? now - 86_400_000
        : shiftStart(now);
  return db.minutes[line].filter((b) => b.t >= from);
}

/* group minute buckets so a 24h chart is not 1440 jittery points */
function groupSize(window: AnalyticsWindow): number {
  if (window === "1h") return 2;
  if (window === "shift") return 10;
  if (window === "24h") return 20;
  return 1; /* 7d buckets are already hourly */
}

export async function fetchAnalytics(
  line: LineId,
  window: AnalyticsWindow,
): Promise<AnalyticsBundle> {
  if (!USE_MOCK) return apiGet<AnalyticsBundle>("/api/analytics", { line, window });
  await latency();
  const now = Date.now();
  const db = getMockDb();
  const buckets = windowBuckets(line, window, now);
  const size = groupSize(window);

  const defectRate: RatePoint[] = [];
  const throughput: ThroughputPoint[] = [];
  for (let i = 0; i < buckets.length; i += size) {
    const group = buckets.slice(i, i + size);
    const inspected = group.reduce((s, b) => s + b.inspected, 0);
    const rejected = group.reduce((s, b) => s + b.rejected, 0);
    const spanMin =
      window === "7d" ? group.length * 60 : group.length || 1;
    if (inspected === 0 && i + size < buckets.length) {
      defectRate.push({ t: group[0].t, rate: 0 });
      throughput.push({ t: group[0].t, ipm: 0 });
      continue;
    }
    defectRate.push({
      t: group[0].t,
      rate: inspected > 0 ? (rejected / inspected) * 100 : 0,
    });
    throughput.push({ t: group[0].t, ipm: inspected / spanMin });
  }

  const byClass: Partial<Record<DefectClass, number>> = {};
  const hist = new Array(HIST_BINS).fill(0);
  let inspected = 0;
  let rejected = 0;
  for (const b of buckets) {
    inspected += b.inspected;
    rejected += b.rejected;
    for (const [cls, n] of Object.entries(b.byClass)) {
      byClass[cls as DefectClass] = (byClass[cls as DefectClass] ?? 0) + (n ?? 0);
    }
    for (let i = 0; i < HIST_BINS; i++) hist[i] += b.hist[i];
  }

  const classDist: ClassCount[] = Object.entries(byClass)
    .map(([cls, count]) => ({ class: cls as DefectClass, count: count ?? 0 }))
    .sort((a, b) => b.count - a.count);

  const scoreHist: HistBin[] = hist.map((count, i) => ({
    x0: i / HIST_BINS,
    x1: (i + 1) / HIST_BINS,
    count: Math.round(count),
  }));

  return {
    line,
    window,
    defectRate,
    throughput,
    classDist,
    scoreHist,
    threshold: db.thresholds[line],
    totals: { inspected, rejected },
  };
}

/* ---- csv export helper shared by the event log ---- */

export function eventsToCsv(events: InspectionEvent[]): string {
  const header = [
    "id",
    "timestamp_iso",
    "line",
    "verdict",
    "anomaly_score",
    "defect_classes",
    "max_confidence",
    "diameter_mm",
    "vlm_report_status",
  ].join(",");
  const rows = events.map((e) => {
    const classes = e.detections.map((d) => d.class).join("|");
    const conf =
      e.detections.length > 0
        ? Math.max(...e.detections.map((d) => d.confidence)).toFixed(3)
        : "";
    const dia =
      e.detections.find((d) => d.measurements?.diameter_mm)?.measurements
        ?.diameter_mm ?? "";
    return [
      e.id,
      new Date(e.timestamp).toISOString(),
      e.line,
      e.verdict,
      e.anomaly_score.toFixed(4),
      `"${classes}"`,
      conf,
      dia,
      e.vlm_report_status,
    ].join(",");
  });
  return [header, ...rows].join("\n");
}
