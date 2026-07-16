import { useMemo } from "react";
import type { ReactNode } from "react";
import { CookieSnapshot } from "../components/CookieSnapshot";
import {
  EmptyState,
  LINE_STATUS_TONE,
  LineBadge,
  Panel,
  StatTile,
  StatusPill,
} from "../components/ui";
import { useAppStore } from "../store/useAppStore";
import { DEFECT_COLORS, DEFECT_LABELS } from "../types";
import type { InspectionEvent } from "../types";
import {
  fmtConfidence,
  fmtInt,
  fmtPct,
  fmtScore,
  fmtTime,
  timeAgo,
} from "../lib/format";
import { CameraFeed } from "./live/CameraFeed";
import { MultiCamFeed } from "./live/MultiCamFeed";
import { topDetection, useNow } from "./live/shared";

/* Live line: the default control room screen. Camera feed hero on the left,
   line status, shift counters and last reject on the right, and a rail of
   recent reject captures across the bottom. */

function TimeAgo({ ts }: { ts: number }) {
  const now = useNow(1000);
  return <span className="tnum font-mono">{timeAgo(ts, now)}</span>;
}

function ConnectionRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[12px] text-ink2">{label}</span>
      <span className="inline-flex items-center gap-1.5">
        <span
          className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-good" : "bg-critical"}`}
        />
        <span
          className={`font-mono text-[11px] ${ok ? "text-ink2" : "text-critical"}`}
        >
          {ok ? "Connected" : "Disconnected"}
        </span>
      </span>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-mute">{label}</span>
      <span className="tnum font-mono text-ink2">{value}</span>
    </div>
  );
}

function RejectThumb({ event }: { event: InspectionEvent }) {
  const top = topDetection(event);
  return (
    <figure className="min-w-0">
      <div className="overflow-hidden rounded-sm border border-hairline">
        <div className="aspect-[4/3]">
          <CookieSnapshot event={event} boxes className="h-full w-full" />
        </div>
      </div>
      <figcaption className="mt-1.5 flex items-center justify-between gap-2">
        <span className="truncate text-[11px] text-ink2">
          {top ? DEFECT_LABELS[top.class] : "Unclassified anomaly"}
        </span>
        <span className="tnum shrink-0 font-mono text-[10px] text-mute">
          {fmtTime(event.timestamp)}
        </span>
      </figcaption>
    </figure>
  );
}

function LastRejectCard({ event }: { event: InspectionEvent | undefined }) {
  const top = event ? topDetection(event) : undefined;
  return (
    <Panel title="Last reject">
      {event ? (
        <div className="flex gap-3">
          <div className="w-28 shrink-0 overflow-hidden rounded-sm border border-hairline">
            <div className="aspect-[4/3]">
              <CookieSnapshot event={event} boxes className="h-full w-full" />
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-1.5 text-[12px]">
            <div className="flex items-center gap-1.5">
              {top && (
                <span
                  className="h-2 w-2 shrink-0 rounded-[2px]"
                  style={{ background: DEFECT_COLORS[top.class] }}
                />
              )}
              <span className="truncate font-medium text-ink">
                {top ? DEFECT_LABELS[top.class] : "Unclassified anomaly"}
              </span>
            </div>
            <DetailRow
              label="Confidence"
              value={top ? fmtConfidence(top.confidence) : "n/a"}
            />
            <DetailRow
              label="Anomaly score"
              value={fmtScore(event.anomaly_score)}
            />
            <DetailRow label="When" value={<TimeAgo ts={event.timestamp} />} />
          </div>
        </div>
      ) : (
        <EmptyState
          title="No rejects yet"
          hint="Reject captures land here the moment the line flags one."
        />
      )}
    </Panel>
  );
}

export default function LiveLine() {
  const line = useAppStore((s) => s.line);
  const lineStates = useAppStore((s) => s.lineStates);
  const counters = useAppStore((s) => s.counters);
  const connections = useAppStore((s) => s.connections);
  const thresholds = useAppStore((s) => s.thresholds);
  const recentEvents = useAppStore((s) => s.recentEvents);

  const rejects = useMemo(
    () =>
      recentEvents
        .filter((e) => e.line === line && e.verdict === "reject")
        .slice(0, 6),
    [recentEvents, line],
  );
  const lastReject = rejects[0];

  const status = lineStates[line];
  const c = counters[line];
  const rate = c.inspected > 0 ? (c.rejected / c.inspected) * 100 : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-3">
        {line === "chips_ahoy_packaging" ? (
          <MultiCamFeed className="lg:col-span-2" />
        ) : (
          <CameraFeed className="lg:col-span-2" />
        )}

        <div className="flex flex-col gap-4">
          <Panel title="Line status">
            <div className="flex items-center justify-between">
              <StatusPill
                tone={LINE_STATUS_TONE[status]}
                label={status}
                pulse={status === "running"}
              />
              <LineBadge line={line} />
            </div>
            <div className="mt-3 space-y-2 border-t border-hairline pt-3">
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-ink2">Reject threshold</span>
                <span className="tnum font-mono text-[12px] text-ink">
                  {fmtScore(thresholds[line])}
                </span>
              </div>
              <ConnectionRow label="Edge device" ok={connections.edge} />
              <ConnectionRow label="UR5e reject arm" ok={connections.ur5e} />
            </div>
          </Panel>

          <div className="grid grid-cols-2 gap-4">
            <StatTile big label="Inspected" value={fmtInt(c.inspected)} />
            <StatTile big label="Passed" value={fmtInt(c.passed)} />
            <StatTile
              big
              label="Rejected"
              value={fmtInt(c.rejected)}
              tone={c.rejected > 0 ? "critical" : "neutral"}
            />
            <StatTile
              big
              label="Reject rate"
              value={fmtPct(rate)}
              tone={rate > 6 ? "warn" : "neutral"}
            />
          </div>

          <LastRejectCard event={lastReject} />
        </div>
      </div>

      <Panel title="Recent rejects">
        {rejects.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {rejects.map((e) => (
              <RejectThumb key={e.id} event={e} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No rejects yet"
            hint="The last six reject captures for this line appear here."
          />
        )}
      </Panel>
    </div>
  );
}
