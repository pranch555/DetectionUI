import { useState } from "react";
import { X } from "lucide-react";
import type { InspectionEvent } from "../../types";
import {
  DEFECT_COLORS,
  DEFECT_LABELS,
  DIAMETER_NOMINAL_MM,
  DIAMETER_TOL_MM,
} from "../../types";
import {
  Button,
  LineBadge,
  Panel,
  Toggle,
  VerdictBadge,
} from "../../components/ui";
import { CookieSnapshot } from "../../components/CookieSnapshot";
import { fmtConfidence, fmtDateTime, fmtMm, fmtScore } from "../../lib/format";
import { useAppStore } from "../../store/useAppStore";

/* Right-side investigation drawer for a selected event. Reads the live copy
   from store.recentEvents when one exists so the socket's vlm_report patch
   lands here without a refetch. */

function ScoreBar({ score, threshold }: { score: number; threshold: number }) {
  const over = score >= threshold;
  const scorePct = Math.min(1, Math.max(0, score)) * 100;
  const thrPct = Math.min(1, Math.max(0, threshold)) * 100;
  return (
    <div>
      <div className="relative h-1.5 w-full rounded-full bg-raised">
        <div
          className={`absolute inset-y-0 left-0 rounded-full ${
            over ? "bg-critical" : "bg-good"
          }`}
          style={{ width: `${scorePct}%` }}
        />
        <div
          className="absolute top-1/2 h-3.5 w-px -translate-y-1/2 bg-ink"
          style={{ left: `${thrPct}%` }}
          title={`Threshold ${fmtScore(threshold)}`}
        />
      </div>
      <div className="tnum mt-1 flex justify-between text-[9px] text-faint">
        <span>0.000</span>
        <span>1.000</span>
      </div>
    </div>
  );
}

function VlmReport({ event }: { event: InspectionEvent }) {
  if (event.vlm_report_status === "ready" && event.vlm_report) {
    return (
      <p className="text-[12px] leading-relaxed text-ink2">
        {event.vlm_report}
      </p>
    );
  }
  if (event.vlm_report_status === "skipped") {
    return (
      <p className="text-[12px] text-faint">
        Report skipped. The VLM queue was saturated when this item was
        flagged.
      </p>
    );
  }
  return (
    <div>
      <div className="flex animate-pulse flex-col gap-1.5">
        <div className="h-2.5 w-full rounded-sm bg-raised" />
        <div className="h-2.5 w-5/6 rounded-sm bg-raised" />
        <div className="h-2.5 w-2/3 rounded-sm bg-raised" />
      </div>
      <p className="mt-2.5 text-[11px] text-faint">
        Report generating on the edge device. It will appear here when ready.
      </p>
    </div>
  );
}

export function DetailPanel({
  event,
  onClose,
}: {
  event: InspectionEvent;
  onClose: () => void;
}) {
  const [heatmap, setHeatmap] = useState(true);
  const [boxes, setBoxes] = useState(true);
  const live = useAppStore((s) =>
    s.recentEvents.find((e) => e.id === event.id),
  );
  const threshold = useAppStore((s) => s.thresholds[event.line]);
  const ev = live ?? event;

  return (
    <Panel
      title="Event detail"
      padded={false}
      className="lg:sticky lg:top-0 lg:max-h-[calc(100vh-9.5rem)] lg:overflow-y-auto"
      actions={
        <>
          <span className="max-w-[130px] truncate font-mono text-[10px] text-faint">
            {ev.id}
          </span>
          <Button onClick={onClose} className="!px-1.5">
            <X size={14} />
            <span className="sr-only">Close detail panel</span>
          </Button>
        </>
      }
    >
      {/* capture with local overlay toggles */}
      <div className="p-3">
        <div className="aspect-[4/3] w-full overflow-hidden rounded-sm border border-hairline">
          <CookieSnapshot
            event={ev}
            heatmap={heatmap}
            boxes={boxes}
            className="h-full w-full"
          />
        </div>
        <div className="mt-2.5 flex items-center gap-5">
          <Toggle checked={heatmap} onChange={setHeatmap} label="Heatmap" />
          <Toggle checked={boxes} onChange={setBoxes} label="Boxes" />
        </div>
      </div>

      {/* facts */}
      <div className="grid grid-cols-[84px_1fr] items-center gap-x-3 gap-y-2 border-t border-hairline px-4 py-3 text-[12px]">
        <span className="text-mute">Time</span>
        <span className="tnum text-ink">{fmtDateTime(ev.timestamp)}</span>
        <span className="text-mute">Line</span>
        <span>
          <LineBadge line={ev.line} />
        </span>
        <span className="text-mute">Verdict</span>
        <span>
          <VerdictBadge verdict={ev.verdict} />
        </span>
        <span className="text-mute">Score</span>
        <span className="tnum text-ink">
          {fmtScore(ev.anomaly_score)}
          <span className="text-mute"> vs threshold {fmtScore(threshold)}</span>
        </span>
        <div className="col-span-2">
          <ScoreBar score={ev.anomaly_score} threshold={threshold} />
        </div>
      </div>

      {/* detections */}
      <div className="border-t border-hairline px-4 py-3">
        <div className="eyebrow mb-2 !text-[10px]">Detections</div>
        {ev.detections.length === 0 ? (
          <p className="text-[12px] text-faint">
            No YOLO detections on this frame.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {ev.detections.map((d, i) => {
              const dia = d.measurements?.diameter_mm;
              const diaOut =
                dia != null &&
                Math.abs(dia - DIAMETER_NOMINAL_MM) > DIAMETER_TOL_MM;
              return (
                <div
                  key={i}
                  className="rounded-sm border border-hairline bg-raised/40 px-2.5 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: DEFECT_COLORS[d.class] }}
                      />
                      <span className="text-[12px] text-ink">
                        {DEFECT_LABELS[d.class]}
                      </span>
                    </span>
                    <span className="tnum text-[12px] text-ink2">
                      {fmtConfidence(d.confidence)}
                    </span>
                  </div>
                  <div className="tnum mt-1 text-[10px] text-mute">
                    bbox [{d.bbox.map((v) => v.toFixed(2)).join(", ")}]
                  </div>
                  {dia != null && (
                    <div className="tnum mt-0.5 text-[10px]">
                      <span className={diaOut ? "text-warn" : "text-ink2"}>
                        {fmtMm(dia)}
                      </span>
                      <span className="text-mute">
                        {" "}
                        vs {fmtMm(DIAMETER_NOMINAL_MM)} nominal
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* stage 3 report */}
      <div className="border-t border-hairline px-4 py-3">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="eyebrow !text-[10px]">Stage 3 report</span>
          <span className="font-mono text-[10px] text-faint">Qwen3-VL</span>
        </div>
        <VlmReport event={ev} />
      </div>
    </Panel>
  );
}
