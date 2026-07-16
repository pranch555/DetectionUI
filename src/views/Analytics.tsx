import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { EmptyState, Panel, Segmented, StatTile } from "../components/ui";
import { useAppStore } from "../store/useAppStore";
import { fetchAnalytics } from "../services/api";
import { fmtInt, fmtPct } from "../lib/format";
import type { AnalyticsBundle, AnalyticsWindow } from "../types";
import { LINE_LABELS } from "../types";
import {
  ClassDistChart,
  DefectRateChart,
  ScoreHistChart,
  ThroughputChart,
} from "./analytics/charts";

const WINDOWS: AnalyticsWindow[] = ["1h", "shift", "24h", "7d"];

const WINDOW_LABELS: Record<AnalyticsWindow, string> = {
  "1h": "the last hour",
  shift: "the current shift",
  "24h": "the last 24 hours",
  "7d": "the last 7 days",
};

const REJECT_RATE_WARN_PCT = 6;
const REFRESH_MS = 60_000;

function ChartSkeleton() {
  return <div className="h-full w-full animate-pulse rounded-sm bg-raised" />;
}

function ChartEmpty({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex h-full items-center justify-center">
      <EmptyState title={title} hint={hint} />
    </div>
  );
}

/* Panel with an eyebrow title, a one-line takeaway axis and a fixed-height
   chart well so the 2x2 grid stays aligned while loading. */
function ChartPanel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <Panel title={title}>
      <p className="mb-3 text-[12px] text-mute">{subtitle}</p>
      <div className="h-[240px]">{children}</div>
    </Panel>
  );
}

export default function Analytics() {
  const line = useAppStore((s) => s.line);
  const [win, setWin] = useState<AnalyticsWindow>("shift");
  const [bundle, setBundle] = useState<AnalyticsBundle | null>(null);
  const [fetching, setFetching] = useState(true);
  const requestId = useRef(0);

  const load = useCallback(() => {
    const id = ++requestId.current;
    setFetching(true);
    fetchAnalytics(line, win)
      .then((b) => {
        if (requestId.current !== id) return;
        setBundle(b);
        setFetching(false);
      })
      .catch(() => {
        if (requestId.current === id) setFetching(false);
      });
  }, [line, win]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const totals = bundle?.totals ?? { inspected: 0, rejected: 0 };
  const rejectRate =
    totals.inspected > 0 ? (totals.rejected / totals.inspected) * 100 : 0;
  const rateHigh = rejectRate > REJECT_RATE_WARN_PCT;

  const peakIpm = useMemo(
    () =>
      bundle && bundle.throughput.length > 0
        ? Math.max(...bundle.throughput.map((p) => p.ipm))
        : 0,
    [bundle],
  );
  const scoreTotal = useMemo(
    () => (bundle ? bundle.scoreHist.reduce((s, b) => s + b.count, 0) : 0),
    [bundle],
  );

  const emptyHint =
    "Pick a wider window or check that the line is running.";

  return (
    <div className="flex flex-col gap-4">
      {/* window control scopes everything below it */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="eyebrow">Line analytics</h1>
          <p className="mt-0.5 text-[12px] text-mute">
            {LINE_LABELS[line]} over {WINDOW_LABELS[win]}, refreshed every
            minute
          </p>
        </div>
        <Segmented options={WINDOWS} value={win} onChange={setWin} />
      </div>

      {/* hold the previous render at reduced opacity while refetching */}
      <div
        className={`flex flex-col gap-4 transition-opacity duration-200 ${
          fetching && bundle ? "opacity-60" : ""
        }`}
      >
        {bundle ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile label="Inspected" value={fmtInt(totals.inspected)} />
            <StatTile label="Rejected" value={fmtInt(totals.rejected)} />
            <StatTile
              label="Reject rate"
              value={fmtPct(rejectRate, 1)}
              tone={rateHigh ? "warn" : "neutral"}
              sub={
                rateHigh
                  ? `above the ${REJECT_RATE_WARN_PCT}% watch level`
                  : undefined
              }
            />
            <StatTile
              label="Peak throughput"
              value={fmtInt(peakIpm)}
              unit="items/min"
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[84px] animate-pulse rounded-md bg-raised" />
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartPanel
            title="Defect rate"
            subtitle="Rejects per hundred inspected"
          >
            {!bundle ? (
              <ChartSkeleton />
            ) : bundle.defectRate.length === 0 ? (
              <ChartEmpty
                title="No inspections in this window"
                hint={emptyHint}
              />
            ) : (
              <DefectRateChart
                points={bundle.defectRate}
                window={bundle.window}
              />
            )}
          </ChartPanel>

          <ChartPanel title="Throughput" subtitle="Items per minute">
            {!bundle ? (
              <ChartSkeleton />
            ) : bundle.throughput.length === 0 ? (
              <ChartEmpty
                title="No inspections in this window"
                hint={emptyHint}
              />
            ) : (
              <ThroughputChart
                points={bundle.throughput}
                window={bundle.window}
              />
            )}
          </ChartPanel>

          <ChartPanel
            title="Defect classes"
            subtitle="Rejects by defect class, most frequent first"
          >
            {!bundle ? (
              <ChartSkeleton />
            ) : bundle.classDist.length === 0 ? (
              <ChartEmpty
                title="No rejects in this window"
                hint="Every item passed. Pick a wider window to see defect history."
              />
            ) : (
              <ClassDistChart rows={bundle.classDist} />
            )}
          </ChartPanel>

          <ChartPanel
            title="Anomaly scores"
            subtitle="Items per anomaly score bin, reject zone in red"
          >
            {!bundle ? (
              <ChartSkeleton />
            ) : scoreTotal === 0 ? (
              <ChartEmpty
                title="No scores in this window"
                hint={emptyHint}
              />
            ) : (
              <ScoreHistChart
                bins={bundle.scoreHist}
                threshold={bundle.threshold}
              />
            )}
          </ChartPanel>
        </div>
      </div>
    </div>
  );
}
