import type {
  Connections,
  DeviceHealth,
  InspectionEvent,
  LineId,
  LineStatus,
  ShiftCounters,
  VlmReportStatus,
} from "../types";
import { LINES } from "../types";
import { BASE_IPM, BASE_REJECT_RATE, getMockDb, histIndex, shiftStart } from "./db";
import type { Bucket, MockDb } from "./db";
import { HIST_BINS } from "./db";
import { makeEvent, vlmText } from "./events";

export interface SimEventMap {
  event: InspectionEvent;
  vlm_report: { id: string; report: string | null; status: VlmReportStatus };
  health: DeviceHealth[];
  line_state: Record<LineId, LineStatus>;
  counters: Record<LineId, ShiftCounters>;
  connections: Connections;
}

type Listener<K extends keyof SimEventMap> = (payload: SimEventMap[K]) => void;

type Episode =
  | { kind: "temp_spike"; until: number }
  | { kind: "vlm_backlog"; until: number }
  | { kind: "yolo_spike"; until: number }
  | { kind: "edge_drop"; until: number }
  | { kind: "line_fault"; line: LineId; until: number }
  | { kind: "line_pause"; line: LineId; until: number };

const rnd = Math.random;
const between = (a: number, b: number) => a + rnd() * (b - a);

/* Drives the mock world forward and emits the same messages the real
   FastAPI websocket will send. Views never talk to this directly. */
export class MockSimulator {
  private db: MockDb;
  private timers: number[] = [];
  private listeners: { [K in keyof SimEventMap]?: Set<Listener<K>> } = {};
  private episode: Episode | null = null;
  private fractional: Record<LineId, number> = {
    ritz_crackers: 0,
    oreo_cookies: 0,
    chips_ahoy_packaging: 0,
  };
  private running = false;

  constructor() {
    this.db = getMockDb();
  }

  on<K extends keyof SimEventMap>(ev: K, cb: Listener<K>): () => void {
    const map = this.listeners as Record<string, Set<Listener<K>>>;
    const set = (map[ev] ??= new Set());
    set.add(cb);
    return () => set.delete(cb);
  }

  private emit<K extends keyof SimEventMap>(ev: K, payload: SimEventMap[K]) {
    (this.listeners[ev] as Set<Listener<K>> | undefined)?.forEach((cb) =>
      cb(payload),
    );
  }

  start() {
    if (this.running) return;
    this.running = true;
    /* initial snapshot so subscribers render immediately */
    this.emit("counters", { ...this.db.counters });
    this.emit("health", this.db.health.map((h) => ({ ...h })));
    this.emit("line_state", { ...this.db.lineStates });
    this.emit("connections", { ...this.db.connections });

    this.timers.push(
      window.setInterval(() => this.tick(), 2000) as unknown as number,
    );
    for (const line of LINES) {
      this.schedulePass(line);
      this.scheduleReject(line);
    }
  }

  stop() {
    this.running = false;
    this.timers.forEach((t) => window.clearInterval(t));
    this.timers = [];
  }

  private lineRunning(line: LineId): boolean {
    return this.db.lineStates[line] === "running" && this.db.connections.edge;
  }

  private currentBucket(line: LineId): Bucket {
    const minuteMs = 60_000;
    const curMinute = Math.floor(Date.now() / minuteMs) * minuteMs;
    const mins = this.db.minutes[line];
    let last = mins[mins.length - 1];
    while (last.t < curMinute) {
      const next: Bucket = {
        t: last.t + minuteMs,
        inspected: 0,
        rejected: 0,
        byClass: {},
        hist: new Array(HIST_BINS).fill(0),
      };
      mins.push(next);
      if (mins.length > 1442) mins.shift();
      last = next;
    }
    return last;
  }

  /* ---- item stream ---- */

  private schedulePass(line: LineId) {
    const delay = between(2200, 6000);
    this.timers.push(
      window.setTimeout(() => {
        if (!this.running) return;
        if (this.lineRunning(line)) {
          const ev = makeEvent(rnd, line, Date.now(), {
            verdict: "pass",
            threshold: this.db.thresholds[line],
          });
          this.pushEvent(ev);
        }
        this.schedulePass(line);
      }, delay) as unknown as number,
    );
  }

  private scheduleReject(line: LineId) {
    const meanSec = 60 / (BASE_IPM[line] * BASE_REJECT_RATE[line]);
    const delay = Math.max(4000, -Math.log(1 - rnd()) * meanSec * 1000);
    this.timers.push(
      window.setTimeout(() => {
        if (!this.running) return;
        if (this.lineRunning(line)) {
          const ev = makeEvent(rnd, line, Date.now(), {
            verdict: "reject",
            threshold: this.db.thresholds[line],
          });
          this.pushEvent(ev);
          this.resolveVlmLater(ev);
        }
        this.scheduleReject(line);
      }, delay) as unknown as number,
    );
  }

  private pushEvent(ev: InspectionEvent) {
    this.db.events.unshift(ev);
    if (this.db.events.length > 16000) this.db.events.pop();

    const bucket = this.currentBucket(ev.line);
    bucket.hist[histIndex(ev.anomaly_score)] += 1;
    if (ev.verdict === "reject") {
      bucket.rejected += 1;
      const cls = ev.detections[0]?.class;
      if (cls) bucket.byClass[cls] = (bucket.byClass[cls] ?? 0) + 1;
      const c = this.db.counters[ev.line];
      c.rejected += 1;
      c.passed = Math.max(0, c.inspected - c.rejected);
    }
    this.emit("event", ev);
  }

  private resolveVlmLater(ev: InspectionEvent) {
    if (ev.vlm_report_status !== "pending") return;
    const backlog = this.episode?.kind === "vlm_backlog";
    const delay = backlog ? between(12000, 22000) : between(3000, 9000);
    const skip = rnd() < (backlog ? 0.25 : 0.05);
    this.timers.push(
      window.setTimeout(() => {
        const stored = this.db.events.find((e) => e.id === ev.id);
        if (!stored) return;
        if (skip) {
          stored.vlm_report_status = "skipped";
          this.emit("vlm_report", { id: ev.id, report: null, status: "skipped" });
        } else {
          const det = stored.detections[0];
          stored.vlm_report = det ? vlmText(rnd, det.class, det) : null;
          stored.vlm_report_status = "ready";
          this.emit("vlm_report", {
            id: ev.id,
            report: stored.vlm_report,
            status: "ready",
          });
        }
      }, delay) as unknown as number,
    );
  }

  /* ---- 2 second world tick: counters, health, episodes ---- */

  private tick() {
    const now = Date.now();
    this.rolloverShiftIfNeeded(now);
    this.advanceEpisode(now);

    for (const line of LINES) {
      if (!this.lineRunning(line)) continue;
      const ipm = BASE_IPM[line] * between(0.92, 1.1);
      this.fractional[line] += (ipm * 2) / 60;
      const add = Math.floor(this.fractional[line]);
      if (add > 0) {
        this.fractional[line] -= add;
        const c = this.db.counters[line];
        c.inspected += add;
        c.passed = Math.max(0, c.inspected - c.rejected);
        const bucket = this.currentBucket(line);
        bucket.inspected += add;
      }
    }
    this.emit("counters", { ...this.db.counters });
    this.updateHealth(now);
  }

  private rolloverShiftIfNeeded(now: number) {
    const s = shiftStart(now);
    for (const line of LINES) {
      if (this.db.counters[line].shift_start !== s) {
        this.db.counters[line] = {
          inspected: 0,
          passed: 0,
          rejected: 0,
          shift_start: s,
        };
      }
    }
  }

  private advanceEpisode(now: number) {
    if (this.episode && now > this.episode.until) {
      if (this.episode.kind === "edge_drop") {
        this.db.connections.edge = true;
        this.db.connections.ur5e = true;
        this.emit("connections", { ...this.db.connections });
      }
      if (
        this.episode.kind === "line_fault" ||
        this.episode.kind === "line_pause"
      ) {
        this.db.lineStates[this.episode.line] = "running";
        this.emit("line_state", { ...this.db.lineStates });
      }
      this.episode = null;
      return;
    }
    if (this.episode) return;
    /* roughly one episode every 3 to 6 minutes */
    if (rnd() > 0.011) return;

    const kind = (
      ["temp_spike", "vlm_backlog", "yolo_spike", "edge_drop", "line_fault", "line_pause"] as const
    )[Math.floor(rnd() * 6)];
    const line = LINES[Math.floor(rnd() * LINES.length)];
    if (kind === "line_fault") {
      this.episode = { kind, line, until: now + between(9000, 17000) };
      this.db.lineStates[line] = "fault";
      this.db.connections.ur5e = rnd() > 0.5;
      this.emit("line_state", { ...this.db.lineStates });
      this.emit("connections", { ...this.db.connections });
    } else if (kind === "line_pause") {
      this.episode = { kind, line, until: now + between(10000, 22000) };
      this.db.lineStates[line] = "paused";
      this.emit("line_state", { ...this.db.lineStates });
    } else if (kind === "edge_drop") {
      this.episode = { kind, until: now + between(4000, 9000) };
      this.db.connections.edge = false;
      this.emit("connections", { ...this.db.connections });
    } else if (kind === "temp_spike") {
      this.episode = { kind, until: now + between(30000, 60000) };
    } else if (kind === "vlm_backlog") {
      this.episode = { kind, until: now + between(20000, 40000) };
    } else {
      this.episode = { kind: "yolo_spike", until: now + between(10000, 20000) };
    }
  }

  private updateHealth(now: number) {
    const modalix = this.db.health[0];
    const breath = Math.sin(now / 45000);
    const ep = this.episode?.kind;

    modalix.status = !this.db.connections.edge
      ? "offline"
      : ep === "temp_spike" || ep === "vlm_backlog" || ep === "yolo_spike"
        ? "degraded"
        : "online";
    modalix.fps = this.db.connections.edge ? 30 + breath * 1.4 + between(-0.6, 0.6) : 0;
    modalix.temp_c +=
      ep === "temp_spike"
        ? between(0.4, 1.1)
        : (58 + breath * 3 - modalix.temp_c) * 0.08 + between(-0.3, 0.3);
    modalix.temp_c = Math.min(86, Math.max(48, modalix.temp_c));
    modalix.mem_used_mb = Math.min(
      15500,
      Math.max(5800, modalix.mem_used_mb + between(-90, 95) + (ep === "vlm_backlog" ? 60 : 0)),
    );
    modalix.stage_latency_ms = {
      efficientad: between(8.2, 13.6) + (ep === "yolo_spike" ? 2 : 0),
      yolo: ep === "yolo_spike" ? between(38, 56) : between(18, 27),
      vlm: ep === "vlm_backlog" ? between(12000, 21000) : between(2600, 5200),
    };
    this.emit("health", this.db.health.map((h) => ({ ...h })));
  }
}

let sim: MockSimulator | null = null;
export function getSimulator(): MockSimulator {
  if (!sim) sim = new MockSimulator();
  return sim;
}
