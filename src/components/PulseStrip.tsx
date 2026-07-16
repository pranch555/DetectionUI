import { useEffect, useMemo, useState } from "react";
import { useAppStore } from "../store/useAppStore";
import { DEFECT_LABELS } from "../types";
import type { InspectionEvent } from "../types";
import { fetchAnalytics } from "../services/api";
import { fmtPct, fmtTime } from "../lib/format";

/* The inspection pulse. Every inspected capture on the selected line appends
   a tick: cream for pass, red and tall for reject. Readable from across the
   floor, and each tick is hoverable for the exact item. */

const MAX_TICKS = 140;

export function PulseStrip() {
  const line = useAppStore((s) => s.line);
  const recentEvents = useAppStore((s) => s.recentEvents);
  const [hover, setHover] = useState<{ ev: InspectionEvent; x: number } | null>(
    null,
  );

  const ticks = useMemo(
    () =>
      recentEvents
        .filter((e) => e.line === line)
        .slice(0, MAX_TICKS)
        .reverse(),
    [recentEvents, line],
  );

  /* true bucketed rate; the tick stream shows all rejects but only a sample
     of passes, so counting ticks would overstate it */
  const [rejectRate15m, setRejectRate15m] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      void fetchAnalytics(line, "1h").then((b) => {
        if (!alive) return;
        const cutoff = Date.now() - 15 * 60_000;
        const recent = b.defectRate.filter((p) => p.t >= cutoff);
        if (recent.length === 0) return setRejectRate15m(null);
        setRejectRate15m(
          recent.reduce((s, p) => s + p.rate, 0) / recent.length,
        );
      });
    load();
    const t = setInterval(load, 30_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [line]);

  return (
    <div className="relative flex h-9 items-end gap-4 border-b border-hairline bg-bg px-4">
      <div
        className="flex h-full flex-1 items-end gap-[2px] overflow-hidden"
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((ev, i) => {
          const reject = ev.verdict === "reject";
          const latest = i === ticks.length - 1;
          return (
            <button
              key={ev.id}
              aria-label={`${ev.verdict} at ${fmtTime(ev.timestamp)}`}
              onMouseEnter={(e) =>
                setHover({ ev, x: e.currentTarget.offsetLeft })
              }
              className={`${latest ? "tick-in" : ""} w-[3px] shrink-0 rounded-t-[1px] ${
                reject
                  ? "h-[22px] bg-critical shadow-[0_0_6px_rgba(208,59,59,0.7)]"
                  : "h-[9px] bg-ink/35 hover:bg-ink/70"
              }`}
            />
          );
        })}
        {ticks.length === 0 && (
          <span className="pb-1 text-[11px] text-faint">
            Waiting for inspection stream
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-2 pb-1.5">
        <span className="eyebrow !text-[9px]">15 min reject</span>
        <span className="tnum text-[13px] font-semibold text-ink">
          {rejectRate15m == null ? "..." : fmtPct(rejectRate15m)}
        </span>
      </div>
      {hover && (
        <div
          className="pointer-events-none absolute bottom-full z-30 mb-1 -translate-x-1/2 whitespace-nowrap rounded-sm border border-hairline2 bg-overlay px-2.5 py-1.5 text-[11px] shadow-lg"
          style={{ left: Math.min(Math.max(hover.x + 16, 80), window.innerWidth - 120) }}
        >
          <span
            className={
              hover.ev.verdict === "reject" ? "text-critical" : "text-good"
            }
          >
            {hover.ev.verdict.toUpperCase()}
          </span>
          <span className="mx-1.5 text-faint">|</span>
          <span className="tnum text-ink2">{fmtTime(hover.ev.timestamp)}</span>
          {hover.ev.detections[0] && (
            <>
              <span className="mx-1.5 text-faint">|</span>
              <span className="text-ink2">
                {DEFECT_LABELS[hover.ev.detections[0].class]}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
