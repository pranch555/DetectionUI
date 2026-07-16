import { useEffect, useState } from "react";
import {
  Activity,
  ChartSpline,
  Rows3,
  ScanEye,
  Settings2,
  TriangleAlert,
} from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { LINES, LINE_COLORS, LINE_LABELS, LINE_SHORT } from "../types";
import lttsLogo from "../assets/ltts-logo-white.svg";
import type { ViewId } from "../types";
import { fmtClock, fmtInt, fmtPct } from "../lib/format";
import { LINE_STATUS_TONE, StatusPill } from "./ui";

const NAV: { id: ViewId; label: string; icon: typeof ScanEye; key: string }[] = [
  { id: "live", label: "Live Line", icon: ScanEye, key: "1" },
  { id: "events", label: "Event Log", icon: Rows3, key: "2" },
  { id: "analytics", label: "Analytics", icon: ChartSpline, key: "3" },
  { id: "health", label: "System Health", icon: Activity, key: "4" },
  { id: "settings", label: "Settings", icon: Settings2, key: "5" },
];

function Clock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="tnum text-[15px] font-medium text-ink2">
      {fmtClock(now)}
    </span>
  );
}

export function Header() {
  const line = useAppStore((s) => s.line);
  const setLine = useAppStore((s) => s.setLine);
  const lineStates = useAppStore((s) => s.lineStates);
  const counters = useAppStore((s) => s.counters);
  const connections = useAppStore((s) => s.connections);

  /* a line the backend does not report yet has no counters/state; fall back
     to an idle line rather than crashing the whole dashboard */
  const c = counters[line] ?? {
    inspected: 0,
    passed: 0,
    rejected: 0,
    shift_start: 0,
  };
  const rejectRate = c.inspected > 0 ? (c.rejected / c.inspected) * 100 : 0;
  const status = lineStates[line] ?? "running";

  return (
    <header className="border-b border-hairline bg-bg">
      {/* full-width LTTS brand banner: the official white logo, centered
          and large, on the media-kit blue */}
      <div className="relative flex h-20 items-center justify-center bg-brand px-4">
        <img
          src={lttsLogo}
          alt="L&amp;T Technology Services"
          className="h-[56px] w-auto"
        />
        <span className="absolute right-4 top-1/2 hidden -translate-y-1/2 font-display text-[11px] font-bold uppercase tracking-[0.24em] text-white/75 lg:inline">
          AI Quality Inspection
        </span>
      </div>

      {/* product row: name, line selector, counters, connection, clock */}
      <div className="flex h-14 items-center gap-5 px-4">
        <div className="flex flex-col justify-center">
          <span className="font-display text-[9px] font-bold uppercase tracking-[0.22em] text-mute">
            Machine vision QC
          </span>
          <span className="font-display text-[17px] font-extrabold uppercase leading-none tracking-[0.06em] text-ink">
            Vision QC
          </span>
        </div>

        <div className="h-7 w-px bg-hairline" />

      {/* inspected-line selector: pick which product program to view */}
      <div className="inline-flex rounded-sm border border-hairline bg-raised p-0.5">
        {LINES.map((l) => (
          <button
            key={l}
            onClick={() => setLine(l)}
            title={LINE_LABELS[l]}
            className={`flex items-center gap-2 rounded-[3px] px-3 py-1.5 font-display text-[11px] font-bold uppercase tracking-[0.1em] transition-colors ${
              l === line ? "bg-brand text-ink" : "text-mute hover:text-ink2"
            }`}
          >
            <span
              className="h-2 w-2 rounded-[2px]"
              style={{ background: LINE_COLORS[l] }}
            />
            {LINE_SHORT[l]}
          </button>
        ))}
      </div>

      <StatusPill
        tone={LINE_STATUS_TONE[status]}
        label={status}
        pulse={status !== "running"}
      />

      <div className="flex-1" />

      {/* shift counters */}
      <div className="hidden items-center gap-5 md:flex">
        {(
          [
            ["Inspected", fmtInt(c.inspected), "text-ink"],
            ["Passed", fmtInt(c.passed), "text-ink2"],
            ["Rejected", fmtInt(c.rejected), "text-critical"],
            ["Reject rate", fmtPct(rejectRate), rejectRate > 6 ? "text-warn" : "text-ink2"],
          ] as const
        ).map(([label, value, cls]) => (
          <div key={label} className="flex flex-col items-end">
            <span className="eyebrow !text-[9px]">{label}</span>
            <span className={`tnum text-[15px] font-semibold leading-tight ${cls}`}>
              {value}
            </span>
          </div>
        ))}
      </div>

      <div className="h-7 w-px bg-hairline" />

      <div className="flex items-center gap-3">
        <span
          title={connections.edge ? "Edge device connected" : "Edge device offline"}
          className="flex items-center gap-1.5"
        >
          <span
            className={`h-2 w-2 rounded-full ${connections.edge ? "bg-good" : "bg-critical pulse-dot"}`}
          />
          <span className="font-mono text-[10px] uppercase tracking-wide text-mute">
            Edge
          </span>
        </span>
          <Clock />
        </div>
      </div>
    </header>
  );
}

export function NavRail() {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const alerts = useAppStore((s) => s.alerts);

  return (
    <nav className="flex w-14 shrink-0 flex-col border-r border-hairline bg-bg py-3 xl:w-60">
      {NAV.map(({ id, label, icon: Icon, key }) => {
        const active = view === id;
        const badge = id === "health" && alerts.length > 0;
        return (
          <button
            key={id}
            onClick={() => setView(id)}
            title={`${label} (${key})`}
            className={`relative mx-2 mb-1 flex h-10 items-center gap-3 rounded-sm px-2.5 transition-colors xl:px-3 ${
              active
                ? "bg-raised text-ink"
                : "text-mute hover:bg-surface hover:text-ink2"
            }`}
          >
            {active && (
              <span className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-accent" />
            )}
            <Icon size={17} strokeWidth={active ? 2.2 : 1.8} />
            <span className="hidden font-display text-[12px] font-semibold uppercase tracking-[0.08em] xl:inline">
              {label}
            </span>
            {badge && (
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-warn xl:top-1/2 xl:-translate-y-1/2" />
            )}
            <kbd className="ml-auto hidden font-mono text-[10px] text-faint xl:inline">
              {key}
            </kbd>
          </button>
        );
      })}
      <div className="flex-1" />
      <div className="mx-2 hidden flex-col border-t border-hairline px-2 pt-4 xl:flex">
        <span className="mb-2.5 font-display text-[14px] font-bold uppercase tracking-[0.14em] text-ink2">
          Powered by
        </span>
        <img
          src={lttsLogo}
          alt="L&amp;T Technology Services"
          className="mb-3.5 h-auto w-full"
        />
        <span className="font-mono text-[10px] leading-4 text-faint">Client: Mondelez QC</span>
        <span className="font-mono text-[10px] leading-4 text-faint">SiMa Modalix DK 3.0</span>
        <span className="font-mono text-[10px] leading-4 text-faint">vision-qc ui v0.1.0</span>
      </div>
    </nav>
  );
}

export function AlertBar() {
  const alerts = useAppStore((s) => s.alerts);
  if (alerts.length === 0) return null;
  const worst = alerts.find((a) => a.severity === "critical") ?? alerts[0];
  const critical = worst.severity === "critical";
  return (
    <div
      role="alert"
      className={`flex items-center gap-2.5 border-b px-4 py-1.5 ${
        critical
          ? "border-critical/40 bg-critical/15 text-critical"
          : "border-warn/40 bg-warn/10 text-warn"
      }`}
    >
      <TriangleAlert size={14} />
      <span className="font-display text-[11px] font-bold uppercase tracking-[0.1em]">
        {critical ? "Fault" : "Warning"}
      </span>
      <span className="text-[12px] text-ink2">{worst.message}</span>
      {alerts.length > 1 && (
        <span className="ml-auto font-mono text-[11px] text-mute">
          +{alerts.length - 1} more in System Health
        </span>
      )}
    </div>
  );
}
