import type { ReactNode } from "react";
import { LINES } from "../types";
import { API_BASE } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import { Panel, Toggle } from "../components/ui";
import ThresholdCard from "./settings/ThresholdCard";
import FeedSourceCard from "./settings/FeedSourceCard";

/* Settings: reject threshold calibration, overlay defaults and reference
   info. One calm column, an instrument bench rather than a consumer
   settings page. */

const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? "1") !== "0";

/* track raised with a hairline, cream thumb, default focus outline kept */
const RANGE_CSS = `
input.qc-range {
  appearance: none;
  -webkit-appearance: none;
  display: block;
  width: 100%;
  height: 20px;
  margin: 0;
  background: transparent;
  cursor: pointer;
}
input.qc-range::-webkit-slider-runnable-track {
  height: 8px;
  border-radius: 4px;
  background: var(--color-raised);
  border: 1px solid var(--color-hairline2);
}
input.qc-range::-webkit-slider-thumb {
  appearance: none;
  -webkit-appearance: none;
  height: 16px;
  width: 16px;
  margin-top: -4px;
  border-radius: 9999px;
  border: none;
  background: var(--color-ink);
  box-shadow: 0 0 0 1px var(--color-bg);
}
input.qc-range::-moz-range-track {
  height: 8px;
  border-radius: 4px;
  background: var(--color-raised);
  border: 1px solid var(--color-hairline2);
}
input.qc-range::-moz-range-thumb {
  height: 16px;
  width: 16px;
  border-radius: 9999px;
  border: none;
  background: var(--color-ink);
  box-shadow: 0 0 0 1px var(--color-bg);
}
`;

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-hairline2 bg-raised px-1 font-mono text-[11px] leading-none text-ink2">
      {children}
    </kbd>
  );
}

function OverlayCard() {
  const overlays = useAppStore((s) => s.overlays);
  const setOverlay = useAppStore((s) => s.setOverlay);
  return (
    <Panel title="Camera and overlay preferences">
      <div className="flex flex-col gap-3">
        <Toggle
          checked={overlays.heatmap}
          onChange={(on) => setOverlay("heatmap", on)}
          label="Anomaly heatmap"
        />
        <Toggle
          checked={overlays.boxes}
          onChange={(on) => setOverlay("boxes", on)}
          label="YOLO boxes"
        />
        <p className="text-[12px] text-mute">
          These are the default overlays for the live view feed. The heatmap
          shades the regions the anomaly detector scored highest; boxes outline
          the defects the YOLO stage localized.
        </p>
      </div>
    </Panel>
  );
}

const SHORTCUTS: { key: string; label: string }[] = [
  { key: "1", label: "Live line" },
  { key: "2", label: "Event log" },
  { key: "3", label: "Analytics" },
  { key: "4", label: "System health" },
  { key: "5", label: "Settings" },
];

function ReferenceCard() {
  return (
    <Panel title="Operation reference">
      <div className="flex flex-col gap-4">
        <div>
          <div className="eyebrow mb-2">Keyboard shortcuts</div>
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {SHORTCUTS.map((s) => (
              <li key={s.key} className="flex items-center gap-2.5">
                <Kbd>{s.key}</Kbd>
                <span className="text-[12px] text-ink2">{s.label}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="border-t border-hairline pt-4">
          <div className="eyebrow mb-2">Shift schedule</div>
          <p className="text-[12px] text-ink2">
            Shifts start at <span className="tnum">06:00</span>,{" "}
            <span className="tnum">14:00</span> and{" "}
            <span className="tnum">22:00</span>. Shift counters reset at shift
            start.
          </p>
        </div>
      </div>
    </Panel>
  );
}

function SystemCard() {
  const rows: { label: string; value: string }[] = [
    { label: "API base", value: API_BASE },
    { label: "Stream", value: USE_MOCK ? "Mock simulator" : "Live websocket" },
    { label: "UI version", value: "v0.1.0" },
    { label: "Edge target", value: "SiMa Modalix DevKit 3.0" },
  ];
  return (
    <Panel title="System" padded={false}>
      <dl className="divide-y divide-hairline">
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex items-center justify-between gap-4 px-4 py-2.5"
          >
            <dt className="text-[12px] text-mute">{r.label}</dt>
            <dd className="truncate font-mono text-[12px] text-ink2">
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export default function Settings() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 pb-4">
      <style>{RANGE_CSS}</style>
      {LINES.map((line) => (
        <ThresholdCard key={line} line={line} />
      ))}
      <FeedSourceCard />
      <OverlayCard />
      <ReferenceCard />
      <SystemCard />
    </div>
  );
}
