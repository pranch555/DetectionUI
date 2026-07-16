import { useAppStore } from "../store/useAppStore";
import type { Alert } from "../store/useAppStore";
import type { Connections, DeviceHealth } from "../types";
import { EmptyState, Panel, StatusPill } from "../components/ui";
import { DeviceCard } from "./health/DeviceCard";
import { StageLatencyPanel } from "./health/StageLatencyPanel";
import { STAGES } from "./health/stages";

/* System Health: edge device telemetry for engineers. Alerts first,
   stage latency as the centerpiece, then device cards, model registry
   and connection links. Everything reads live from the store. */

function AlertsPanel({ alerts }: { alerts: Alert[] }) {
  return (
    <Panel
      title="Alerts"
      actions={
        alerts.length > 0 ? (
          <span className="font-mono text-[11px] text-mute">
            {alerts.length} active
          </span>
        ) : undefined
      }
    >
      {alerts.length === 0 ? (
        <div className="flex items-center gap-3">
          <span className="h-2 w-2 shrink-0 rounded-full bg-good" />
          <span className="font-display text-[12px] font-bold uppercase tracking-[0.1em] text-ink">
            All systems nominal
          </span>
          <span className="text-[12px] text-mute">
            Latency, temperature and connections are inside limits.
          </span>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {alerts.map((a) => (
            <li key={a.id} className="flex items-center gap-3">
              <span className="w-[104px] shrink-0">
                <StatusPill
                  tone={a.severity === "critical" ? "critical" : "warn"}
                  label={a.severity === "critical" ? "Critical" : "Warning"}
                />
              </span>
              <span className="text-[13px] text-ink2">{a.message}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ModelRegistryPanel({ device }: { device: DeviceHealth | undefined }) {
  return (
    <Panel title="Model registry" padded={false}>
      {!device ? (
        <EmptyState
          title="Waiting for telemetry"
          hint="Model versions appear once the edge device reports in."
        />
      ) : (
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-hairline">
              <th className="eyebrow px-4 py-2.5 text-left">Stage</th>
              <th className="eyebrow px-4 py-2.5 text-left">Role</th>
              <th className="eyebrow px-4 py-2.5 text-left">Model version</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {STAGES.map((s) => (
              <tr key={s.key}>
                <td className="px-4 py-2.5 font-display text-[12px] font-bold uppercase tracking-[0.1em] text-ink">
                  {s.name}
                </td>
                <td className="px-4 py-2.5 text-[12px] text-mute">{s.role}</td>
                <td className="px-4 py-2.5 font-mono text-[12px] text-ink2">
                  {device.model_versions[s.key]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

function ConnectionRow({
  up,
  downTone,
  label,
  sub,
  upCopy,
  downCopy,
}: {
  up: boolean;
  downTone: "warn" | "critical";
  label: string;
  sub: string;
  upCopy: string;
  downCopy: string;
}) {
  const dot = up
    ? "bg-good"
    : downTone === "critical"
      ? "bg-critical pulse-dot"
      : "bg-warn pulse-dot";
  const statusText = up
    ? "text-good"
    : downTone === "critical"
      ? "text-critical"
      : "text-warn";
  return (
    <div className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${dot}`} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-[12px] font-bold uppercase tracking-[0.1em] text-ink">
            {label}
          </span>
          <span className="font-mono text-[11px] text-mute">{sub}</span>
        </div>
        <div className="mt-0.5 text-[12px] text-mute">
          {up ? upCopy : downCopy}
        </div>
      </div>
      <span
        className={`shrink-0 font-display text-[11px] font-bold uppercase tracking-[0.12em] ${statusText}`}
      >
        {up ? "Connected" : "Disconnected"}
      </span>
    </div>
  );
}

function ConnectionsPanel({ connections }: { connections: Connections }) {
  return (
    <Panel title="Connections">
      <div className="flex flex-col divide-y divide-hairline">
        <ConnectionRow
          up={connections.edge}
          downTone="critical"
          label="Edge device"
          sub="SiMa Modalix DevKit 3.0 link"
          upCopy="Streaming inspection events and telemetry from the line."
          downCopy="Live inspection stream is stale until the link recovers."
        />
        <ConnectionRow
          up={connections.ur5e}
          downTone="warn"
          label="UR5e reject arm"
          sub="Actuator link"
          upCopy="Diverting rejected items automatically."
          downCopy="Rejects divert to the manual chute until the arm reconnects."
        />
      </div>
    </Panel>
  );
}

export default function SystemHealth() {
  const health = useAppStore((s) => s.health);
  const connections = useAppStore((s) => s.connections);
  const alerts = useAppStore((s) => s.alerts);

  const modalix = health.find((h) => h.device === "modalix");
  const jetson = health.find((h) => h.device === "jetson");

  return (
    <div className="flex flex-col gap-4">
      <AlertsPanel alerts={alerts} />

      <StageLatencyPanel device={modalix} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DeviceCard
          title="SiMa Modalix DevKit 3.0"
          role="Primary edge device. Runs the full inspection pipeline."
          health={modalix}
        />
        <DeviceCard
          title="Jetson Orin Nano"
          role="Standby alternative. Takes over if the Modalix drops."
          health={jetson}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ModelRegistryPanel device={modalix} />
        <ConnectionsPanel connections={connections} />
      </div>
    </div>
  );
}
