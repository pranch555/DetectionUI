import { useEffect, useRef, useState } from "react";
import type { StageLatency } from "../../types";

/* Ring buffer of recent stage latency samples, fed by store.health
   changes. The store replaces the health array (and each device's
   stage_latency_ms object) on every socket tick, so the effect fires
   once per ~2 s sample. */

export const HISTORY_CAPACITY = 90;

export interface LatencyHistory {
  efficientad: number[];
  yolo: number[];
  vlm: number[];
}

const EMPTY: LatencyHistory = { efficientad: [], yolo: [], vlm: [] };

export function useLatencyHistory(
  latency: StageLatency | undefined,
): LatencyHistory {
  const [history, setHistory] = useState<LatencyHistory>(EMPTY);
  /* guard against duplicate pushes (strict mode re-runs effects) */
  const lastRef = useRef<StageLatency | null>(null);

  useEffect(() => {
    if (!latency || lastRef.current === latency) return;
    lastRef.current = latency;
    setHistory((prev) => ({
      efficientad: [...prev.efficientad, latency.efficientad].slice(
        -HISTORY_CAPACITY,
      ),
      yolo: [...prev.yolo, latency.yolo].slice(-HISTORY_CAPACITY),
      vlm: [...prev.vlm, latency.vlm].slice(-HISTORY_CAPACITY),
    }));
  }, [latency]);

  return history;
}
