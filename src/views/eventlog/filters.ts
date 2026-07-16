import type {
  DefectClass,
  EventQuery,
  InspectionEvent,
  LineId,
} from "../../types";

/* Filter model for the defect event log. The view keeps this state, the
   table queries with buildQuery, and matchesFilters mirrors the API
   semantics so live socket arrivals can be counted without a refetch. */

export type LineFilter = "all" | LineId;
export type VerdictFilter = "rejects" | "all";
export type RangePreset = "1h" | "8h" | "24h";

export interface LogFilters {
  line: LineFilter;
  verdict: VerdictFilter;
  /* empty array means all classes */
  classes: DefectClass[];
  /* 0..100 percent, debounced by the view before it lands here */
  minConfidence: number;
  range: RangePreset;
}

export const PAGE_SIZE = 50;
export const EXPORT_LIMIT = 5000;

const RANGE_MS: Record<RangePreset, number> = {
  "1h": 3_600_000,
  "8h": 8 * 3_600_000,
  "24h": 24 * 3_600_000,
};

export function buildQuery(
  f: LogFilters,
  offset: number,
  limit: number = PAGE_SIZE,
): EventQuery {
  return {
    line: f.line === "all" ? undefined : f.line,
    verdict: f.verdict === "rejects" ? "reject" : undefined,
    classes: f.classes.length > 0 ? f.classes : undefined,
    minConfidence: f.minConfidence > 0 ? f.minConfidence / 100 : undefined,
    from: Date.now() - RANGE_MS[f.range],
    limit,
    offset,
  };
}

/* Same predicate the mock API applies, used on store.recentEvents to count
   new arrivals since the last query without shifting rows under the user. */
export function matchesFilters(e: InspectionEvent, f: LogFilters): boolean {
  if (f.line !== "all" && e.line !== f.line) return false;
  if (f.verdict === "rejects" && e.verdict !== "reject") return false;
  if (
    f.classes.length > 0 &&
    !e.detections.some((d) => f.classes.includes(d.class))
  ) {
    return false;
  }
  if (f.minConfidence > 0 && e.detections.length > 0) {
    const min = f.minConfidence / 100;
    if (!e.detections.some((d) => d.confidence >= min)) return false;
  }
  return true;
}
