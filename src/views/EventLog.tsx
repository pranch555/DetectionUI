import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import type { DefectClass, EventPage, InspectionEvent } from "../types";
import { DEFECT_CLASSES } from "../types";
import { eventsToCsv, fetchEvents } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import { fmtInt } from "../lib/format";
import { FilterBar } from "./eventlog/FilterBar";
import { EventTable } from "./eventlog/EventTable";
import { DetailPanel } from "./eventlog/DetailPanel";
import {
  buildQuery,
  EXPORT_LIMIT,
  matchesFilters,
  PAGE_SIZE,
} from "./eventlog/filters";
import type {
  LineFilter,
  LogFilters,
  RangePreset,
  VerdictFilter,
} from "./eventlog/filters";

/* Defect event log: reverse-chronological investigation table over flagged
   items with a right-side detail drawer. History comes from fetchEvents;
   live arrivals are counted from store.recentEvents and loaded on demand so
   rows never shift under the user. */

export default function EventLog() {
  const [line, setLine] = useState<LineFilter>("all");
  const [verdict, setVerdict] = useState<VerdictFilter>("rejects");
  const [classes, setClasses] = useState<DefectClass[]>([]);
  const [range, setRange] = useState<RangePreset>("24h");
  /* slider value updates instantly; the query uses the debounced copy */
  const [confInput, setConfInput] = useState(0);
  const [minConfidence, setMinConfidence] = useState(0);

  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<EventPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [queryAt, setQueryAt] = useState(() => Date.now());
  const [refreshKey, setRefreshKey] = useState(0);
  const [selected, setSelected] = useState<InspectionEvent | null>(null);
  const [exporting, setExporting] = useState(false);
  const seq = useRef(0);

  /* debounce the confidence slider ~300ms */
  useEffect(() => {
    if (confInput === minConfidence) return;
    const t = setTimeout(() => {
      setMinConfidence(confInput);
      setOffset(0);
    }, 300);
    return () => clearTimeout(t);
  }, [confInput, minConfidence]);

  const filters: LogFilters = useMemo(
    () => ({ line, verdict, classes, minConfidence, range }),
    [line, verdict, classes, minConfidence, range],
  );

  /* run the query whenever filters or page change; drop stale responses */
  useEffect(() => {
    const id = ++seq.current;
    const issuedAt = Date.now();
    setLoading(true);
    void fetchEvents(buildQuery(filters, offset)).then((p) => {
      if (seq.current !== id) return;
      setPage(p);
      setQueryAt(issuedAt);
      setLoading(false);
    });
  }, [filters, offset, refreshKey]);

  /* live merge: count new rejects matching the filters since the last query */
  const recentEvents = useAppStore((s) => s.recentEvents);
  const newCount = useMemo(
    () =>
      recentEvents.filter(
        (e) =>
          e.timestamp > queryAt &&
          e.verdict === "reject" &&
          matchesFilters(e, filters),
      ).length,
    [recentEvents, queryAt, filters],
  );

  const changeLine = (l: LineFilter) => {
    setLine(l);
    setOffset(0);
    if (l !== "all") {
      setClasses((cs) => cs.filter((c) => DEFECT_CLASSES[l].includes(c)));
    }
  };
  const changeVerdict = (v: VerdictFilter) => {
    setVerdict(v);
    setOffset(0);
  };
  const toggleClass = (c: DefectClass) => {
    setClasses((cs) =>
      cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c],
    );
    setOffset(0);
  };
  const changeRange = (r: RangePreset) => {
    setRange(r);
    setOffset(0);
  };

  const loadNewEvents = () => {
    setOffset(0);
    setRefreshKey((k) => k + 1);
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const all = await fetchEvents(buildQuery(filters, 0, EXPORT_LIMIT));
      const csv = eventsToCsv(all.events);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `defect-log-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <FilterBar
        line={line}
        onLine={changeLine}
        verdict={verdict}
        onVerdict={changeVerdict}
        classes={classes}
        onToggleClass={toggleClass}
        minConfidence={confInput}
        onMinConfidence={setConfInput}
        range={range}
        onRange={changeRange}
        onExport={() => void exportCsv()}
        exporting={exporting}
      />

      <div
        className={`grid items-start gap-4 ${
          selected
            ? "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px]"
            : "grid-cols-1"
        }`}
      >
        <div className="relative min-w-0">
          {newCount > 0 && (
            <button
              onClick={loadNewEvents}
              className="absolute left-1/2 top-12 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-good/40 bg-overlay px-3 py-1 font-display text-[11px] font-bold uppercase tracking-[0.1em] text-good shadow-lg transition-colors hover:border-good"
            >
              <ArrowUp size={12} />
              <span className="tnum">{fmtInt(newCount)}</span>
              {newCount === 1 ? "new event" : "new events"}
            </button>
          )}
          <EventTable
            page={page}
            loading={loading}
            offset={offset}
            onPrev={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
            onNext={() => setOffset((o) => o + PAGE_SIZE)}
            selectedId={selected?.id ?? null}
            onSelect={setSelected}
          />
        </div>

        {selected && (
          <DetailPanel event={selected} onClose={() => setSelected(null)} />
        )}
      </div>
    </div>
  );
}
