import { useEffect, useMemo, useRef, useState } from "react";
import type { HistBin, LineId } from "../../types";
import { LINE_LABELS } from "../../types";
import { fetchAnalytics } from "../../services/api";
import { useAppStore } from "../../store/useAppStore";
import { Button, LineBadge, Panel } from "../../components/ui";
import { fmtPct, fmtScore } from "../../lib/format";

/* Reject threshold calibration card for one production line. The slider only
   proposes a value; nothing reaches the line until the operator confirms the
   inline apply step. */

const THRESHOLD_MIN = 0.3;
const THRESHOLD_MAX = 0.8;
const THRESHOLD_STEP = 0.005;

/* Hand rolled 24h anomaly score histogram. Bins at or above the proposed
   threshold render in critical because those items would flag. */
function ScoreHistogram({
  bins,
  threshold,
}: {
  bins: HistBin[];
  threshold: number;
}) {
  const W = 400;
  const H = 40;
  const GAP = 2;
  const max = Math.max(1, ...bins.map((b) => b.count));
  const bw = W / bins.length;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="h-10 w-full"
      aria-hidden="true"
    >
      {bins.map((b, i) => {
        if (b.count === 0) return null;
        const h = Math.max(1.5, (b.count / max) * H);
        const flagged = (b.x0 + b.x1) / 2 >= threshold;
        return (
          <rect
            key={b.x0}
            x={i * bw + GAP / 2}
            y={H - h}
            width={bw - GAP}
            height={h}
            fill={flagged ? "var(--color-critical)" : "var(--color-ink)"}
            opacity={flagged ? 0.75 : 0.22}
          />
        );
      })}
      <rect
        x={threshold * W - 0.75}
        y={0}
        width={1.5}
        height={H}
        fill="var(--color-ink)"
        opacity={0.55}
      />
    </svg>
  );
}

export default function ThresholdCard({ line }: { line: LineId }) {
  const applied = useAppStore((s) => s.thresholds[line]);
  const applyThreshold = useAppStore((s) => s.applyThreshold);

  /* null means the slider tracks the applied value */
  const [proposed, setProposed] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [applying, setApplying] = useState(false);
  const [note, setNote] = useState<"applied" | "failed" | null>(null);
  const [bins, setBins] = useState<HistBin[] | null>(null);
  const noteTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void fetchAnalytics(line, "24h").then((bundle) => {
      if (!cancelled) setBins(bundle.scoreHist);
    });
    return () => {
      cancelled = true;
    };
  }, [line]);

  useEffect(() => () => window.clearTimeout(noteTimer.current), []);

  const value = proposed ?? applied;
  const pending = proposed != null && Math.abs(proposed - applied) > 1e-9;

  /* share of the 24h score mass at or above the proposed threshold, with a
     linear split for the bin the threshold lands in */
  const flaggedPct = useMemo(() => {
    if (!bins) return null;
    let total = 0;
    let above = 0;
    for (const b of bins) {
      total += b.count;
      if (b.x0 >= value) above += b.count;
      else if (b.x1 > value) above += b.count * ((b.x1 - value) / (b.x1 - b.x0));
    }
    return total > 0 ? (above / total) * 100 : 0;
  }, [bins, value]);

  const propose = (v: number) => {
    setProposed(v);
    setConfirming(false);
    setNote(null);
  };

  const revert = () => {
    setProposed(null);
    setConfirming(false);
  };

  const confirmApply = async () => {
    if (proposed == null) return;
    setApplying(true);
    try {
      await applyThreshold(line, proposed);
      setProposed(null);
      setConfirming(false);
      setNote("applied");
      window.clearTimeout(noteTimer.current);
      noteTimer.current = window.setTimeout(() => setNote(null), 3000);
    } catch {
      setNote("failed");
    } finally {
      setApplying(false);
    }
  };

  return (
    <Panel title="Reject threshold" actions={<LineBadge line={line} />}>
      <div className="flex flex-col gap-4">
        {/* applied readout and proposed value */}
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="eyebrow">Applied</div>
            <div className="tnum mt-1 text-[34px] font-semibold leading-none text-ink">
              {fmtScore(applied)}
            </div>
          </div>
          <div className="text-right">
            <div className="eyebrow">Proposed</div>
            <div
              className={`tnum mt-1 text-[20px] font-medium leading-none ${
                pending ? "text-ink" : "text-mute"
              }`}
            >
              {fmtScore(value)}
            </div>
          </div>
        </div>

        {/* proposal slider; .qc-range is styled once in Settings.tsx */}
        <div>
          <input
            type="range"
            min={THRESHOLD_MIN}
            max={THRESHOLD_MAX}
            step={THRESHOLD_STEP}
            value={value}
            onChange={(e) => propose(Number(e.target.value))}
            className="qc-range"
            aria-label={`Proposed reject threshold for ${LINE_LABELS[line]}`}
          />
          <div className="mt-1 flex justify-between">
            <span className="tnum text-[10px] text-faint">
              {fmtScore(THRESHOLD_MIN)}
            </span>
            <span className="tnum text-[10px] text-faint">
              {fmtScore(THRESHOLD_MAX)}
            </span>
          </div>
        </div>

        {/* context strip: 24h score distribution and flag estimate */}
        <div>
          {bins ? (
            <>
              <ScoreHistogram bins={bins} threshold={value} />
              <div className="mt-1.5 text-[12px] text-mute">
                Anomaly scores, last 24h. At{" "}
                <span className="tnum text-ink2">{fmtScore(value)}</span>{" "}
                roughly{" "}
                <span className="tnum text-ink2">
                  {fmtPct(flaggedPct ?? 0)}
                </span>{" "}
                of items would flag.
              </div>
            </>
          ) : (
            <div className="flex h-10 items-center text-[12px] text-faint">
              Loading 24h score distribution
            </div>
          )}
        </div>

        {pending && !confirming && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-hairline2 bg-raised px-3 py-2">
            <span className="text-[12px] text-ink2">
              Pending change:{" "}
              <span className="tnum text-ink">{fmtScore(applied)}</span> to{" "}
              <span className="tnum text-ink">{fmtScore(value)}</span>
            </span>
            <div className="flex items-center gap-2">
              <Button variant="primary" onClick={() => setConfirming(true)}>
                Apply threshold
              </Button>
              <Button variant="ghost" onClick={revert}>
                Revert
              </Button>
            </div>
          </div>
        )}

        {pending && confirming && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-critical/40 bg-critical/10 px-3 py-2">
            <span className="max-w-sm text-[12px] text-ink2">
              Apply <span className="tnum text-ink">{fmtScore(value)}</span> to{" "}
              {LINE_LABELS[line]}? Items scoring above it will be rejected on
              the running line.
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="danger"
                onClick={() => void confirmApply()}
                disabled={applying}
              >
                {applying ? "Applying" : "Confirm apply"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setConfirming(false)}
                disabled={applying}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {note === "applied" && (
          <div className="flex items-center gap-2 text-[12px] text-good">
            <span className="h-1.5 w-1.5 rounded-full bg-good" />
            Threshold applied
          </div>
        )}
        {note === "failed" && (
          <div className="text-[12px] text-critical">
            Could not apply the threshold. Check the edge connection and try
            again.
          </div>
        )}
      </div>
    </Panel>
  );
}
