import type { DeviceHealth, DeviceStatus } from "../../types";
import { FPS_FLOOR, TEMP_LIMIT_C } from "../../types";
import { fmtMem, fmtMs, fmtTemp } from "../../lib/format";
import { Panel, StatusPill } from "../../components/ui";
import type { Tone } from "../../components/ui";
import { MeterBar } from "./MeterBar";

const STATUS_TONE: Record<DeviceStatus, Tone> = {
  online: "good",
  degraded: "warn",
  offline: "critical",
  standby: "neutral",
};

const TEMP_WARN_C = 72;
const MEM_WARN_RATIO = 0.85;

export function DeviceCard({
  title,
  role,
  health,
}: {
  title: string;
  role: string;
  health: DeviceHealth | undefined;
}) {
  if (!health) {
    return (
      <Panel title={title}>
        <div className="py-8 text-center text-[12px] text-mute">
          Waiting for telemetry
        </div>
      </Panel>
    );
  }

  const standby = health.status === "standby";
  const active = health.status === "online" || health.status === "degraded";
  const onPath =
    health.stage_latency_ms.efficientad + health.stage_latency_ms.yolo;
  const memRatio =
    health.mem_total_mb > 0 ? health.mem_used_mb / health.mem_total_mb : 0;
  const memWarn = memRatio > MEM_WARN_RATIO;

  const fpsClass =
    active && health.fps < FPS_FLOOR ? "text-warn" : "text-ink";
  const tempClass =
    health.temp_c > TEMP_LIMIT_C
      ? "text-critical"
      : health.temp_c > TEMP_WARN_C
        ? "text-warn"
        : "text-ink";

  return (
    <Panel
      title={title}
      actions={<StatusPill tone={STATUS_TONE[health.status]} label={health.status} />}
    >
      <div className="text-[12px] text-mute">{role}</div>

      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <div className="eyebrow">Camera FPS</div>
          <div
            className={`tnum mt-1.5 text-[32px] font-semibold leading-none ${fpsClass}`}
          >
            {standby ? "--" : health.fps.toFixed(1)}
          </div>
          <div className="mt-1.5 font-mono text-[10px] text-faint">
            floor {FPS_FLOOR} fps
          </div>
        </div>
        <div>
          <div className="eyebrow">On path latency</div>
          <div className="tnum mt-1.5 text-[32px] font-semibold leading-none text-ink">
            {standby ? "--" : fmtMs(onPath)}
          </div>
          <div className="mt-1.5 font-mono text-[10px] text-faint">
            EfficientAD + YOLO
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 border-t border-hairline pt-4">
        <div>
          <div className="eyebrow">Temperature</div>
          <div
            className={`tnum mt-1.5 text-[20px] font-semibold leading-tight ${tempClass}`}
          >
            {fmtTemp(health.temp_c)}
          </div>
          <div className="mt-1 font-mono text-[10px] text-faint">
            limit {TEMP_LIMIT_C} C
          </div>
        </div>
        <div>
          <div className="eyebrow">Memory</div>
          <div
            className={`tnum mt-1.5 text-[20px] font-semibold leading-tight ${
              memWarn ? "text-warn" : "text-ink"
            }`}
          >
            {fmtMem(health.mem_used_mb, health.mem_total_mb)}
          </div>
          <MeterBar
            className="mt-2"
            ratio={memRatio}
            tone={memWarn ? "warn" : "neutral"}
          />
        </div>
      </div>
    </Panel>
  );
}
