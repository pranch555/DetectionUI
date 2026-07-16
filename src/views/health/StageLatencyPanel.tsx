import type { DeviceHealth } from "../../types";
import { LATENCY_BUDGET_MS } from "../../types";
import { fmtMs } from "../../lib/format";
import { EmptyState, Panel } from "../../components/ui";
import { MeterBar } from "./MeterBar";
import { Sparkline } from "./Sparkline";
import { STAGES } from "./stages";
import { useLatencyHistory } from "./useLatencyHistory";

/* Centerpiece: per stage latency for the active device, with a live
   sparkline per stage and a combined budget readout for the two on path
   stages. Fixed column widths so live updates never shift the layout. */

function StageRow({
  name,
  role,
  value,
  samples,
}: {
  name: string;
  role: string;
  value: string;
  samples: number[];
}) {
  return (
    <div className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
      <div className="w-44 shrink-0">
        <div className="font-display text-[12px] font-bold uppercase tracking-[0.1em] text-ink">
          {name}
        </div>
        <div className="mt-0.5 text-[11px] text-mute">{role}</div>
      </div>
      <div className="flex min-w-0 flex-1 justify-end">
        <Sparkline values={samples} />
      </div>
      <div className="w-28 shrink-0 text-right">
        <span className="tnum text-[24px] font-semibold leading-none text-ink">
          {value}
        </span>
      </div>
    </div>
  );
}

export function StageLatencyPanel({
  device,
}: {
  device: DeviceHealth | undefined;
}) {
  const history = useLatencyHistory(device?.stage_latency_ms);

  if (!device) {
    return (
      <Panel title="Stage latency">
        <EmptyState
          title="Waiting for telemetry"
          hint="Stage latency appears once the edge device reports in."
        />
      </Panel>
    );
  }

  const lat = device.stage_latency_ms;
  const onPath = lat.efficientad + lat.yolo;
  const over = onPath > LATENCY_BUDGET_MS;
  const [effad, yolo, vlm] = STAGES;

  return (
    <Panel
      title="Stage latency"
      actions={
        <span className="font-mono text-[11px] text-mute">
          last 90 samples, 2 s cadence
        </span>
      }
    >
      <div className="flex flex-col divide-y divide-hairline">
        <StageRow
          name={effad.name}
          role={effad.role}
          value={fmtMs(lat.efficientad)}
          samples={history.efficientad}
        />
        <StageRow
          name={yolo.name}
          role={yolo.role}
          value={fmtMs(lat.yolo)}
          samples={history.yolo}
        />

        {/* combined budget for the two on path stages */}
        <div className="flex items-center gap-4 py-3">
          <div className="w-44 shrink-0">
            <div className="font-display text-[12px] font-bold uppercase tracking-[0.1em] text-ink">
              On path total
            </div>
            <div className="mt-0.5 text-[11px] text-mute">
              EfficientAD + YOLO per frame
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <MeterBar
              ratio={onPath / LATENCY_BUDGET_MS}
              tone={over ? "critical" : "neutral"}
            />
            <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-mute">
              <span>0 ms</span>
              <span>{LATENCY_BUDGET_MS} ms budget</span>
            </div>
          </div>
          <div className="w-28 shrink-0 text-right">
            <div
              className={`tnum text-[28px] font-semibold leading-none ${
                over ? "text-critical" : "text-good"
              }`}
            >
              {fmtMs(onPath)}
            </div>
            <div className="mt-1 font-mono text-[10px] text-mute">
              {over ? "over budget" : "inside budget"}
            </div>
          </div>
        </div>

        <StageRow
          name={vlm.name}
          role={vlm.role}
          value={fmtMs(lat.vlm)}
          samples={history.vlm}
        />
      </div>
    </Panel>
  );
}
