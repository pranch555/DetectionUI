import type { ReactNode } from "react";
import { Download } from "lucide-react";
import type { DefectClass } from "../../types";
import { DEFECT_CLASSES, DEFECT_COLORS, DEFECT_LABELS } from "../../types";
import { Button, Panel, Segmented } from "../../components/ui";
import type { LineFilter, RangePreset, VerdictFilter } from "./filters";

/* Compact single-row filter strip above the event table. */

const LINE_OPTIONS: LineFilter[] = [
  "all",
  "ritz_crackers",
  "oreo_cookies",
  "chips_ahoy_packaging",
];
const LINE_OPTION_LABELS: Record<LineFilter, string> = {
  all: "All",
  ritz_crackers: "Ritz Crackers",
  oreo_cookies: "Oreo Cookies",
  chips_ahoy_packaging: "Chips Pkg",
};

const VERDICT_OPTIONS: VerdictFilter[] = ["rejects", "all"];
const RANGE_OPTIONS: RangePreset[] = ["1h", "8h", "24h"];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="eyebrow !text-[9px]">{label}</span>
      {children}
    </div>
  );
}

export function FilterBar({
  line,
  onLine,
  verdict,
  onVerdict,
  classes,
  onToggleClass,
  minConfidence,
  onMinConfidence,
  range,
  onRange,
  onExport,
  exporting,
}: {
  line: LineFilter;
  onLine: (l: LineFilter) => void;
  verdict: VerdictFilter;
  onVerdict: (v: VerdictFilter) => void;
  classes: DefectClass[];
  onToggleClass: (c: DefectClass) => void;
  minConfidence: number;
  onMinConfidence: (v: number) => void;
  range: RangePreset;
  onRange: (r: RangePreset) => void;
  onExport: () => void;
  exporting: boolean;
}) {
  const visibleClasses: DefectClass[] =
    line === "all"
      ? [
          ...DEFECT_CLASSES.ritz_crackers,
          ...DEFECT_CLASSES.chips_ahoy_packaging,
        ]
      : DEFECT_CLASSES[line];

  return (
    <Panel padded={false}>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-2.5 px-3 py-2.5">
        <Field label="Line">
          <Segmented
            options={LINE_OPTIONS}
            value={line}
            onChange={onLine}
            renderOption={(v) => LINE_OPTION_LABELS[v]}
          />
        </Field>

        <Field label="Verdict">
          <Segmented
            options={VERDICT_OPTIONS}
            value={verdict}
            onChange={onVerdict}
            renderOption={(v) => (v === "rejects" ? "Rejects" : "All")}
          />
        </Field>

        <Field label="Defect class">
          <div className="flex max-w-xl flex-wrap items-center gap-1.5 py-0.5">
            {visibleClasses.map((cls) => {
              const on = classes.includes(cls);
              return (
                <button
                  key={cls}
                  onClick={() => onToggleClass(cls)}
                  aria-pressed={on}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                    on
                      ? "border-ink2 bg-raised text-ink"
                      : "border-hairline text-mute hover:border-hairline2 hover:text-ink2"
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ background: DEFECT_COLORS[cls] }}
                  />
                  {DEFECT_LABELS[cls]}
                </button>
              );
            })}
          </div>
        </Field>

        <Field label="Min confidence">
          <div className="flex h-[26px] items-center gap-2">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={minConfidence}
              onChange={(e) => onMinConfidence(Number(e.target.value))}
              aria-label="Minimum detection confidence"
              className="h-1 w-24 cursor-pointer accent-ink2"
            />
            <span className="tnum w-9 text-right text-[11px] text-ink2">
              {minConfidence}%
            </span>
          </div>
        </Field>

        <Field label="Range">
          <Segmented options={RANGE_OPTIONS} value={range} onChange={onRange} />
        </Field>

        <div className="ml-auto">
          <Button onClick={onExport} disabled={exporting}>
            <Download size={13} />
            {exporting ? "Exporting" : "Export CSV"}
          </Button>
        </div>
      </div>
    </Panel>
  );
}
