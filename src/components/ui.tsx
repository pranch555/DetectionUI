import type { ReactNode } from "react";
import type { LineId, LineStatus, Verdict } from "../types";
import { LINE_COLORS, LINE_SHORT } from "../types";

/* Shared primitives. Panels stay quiet: surface, hairline, eyebrow title.
   Color appears only through StatusPill, LineBadge and chart marks. */

export function Panel({
  title,
  actions,
  children,
  className = "",
  padded = true,
}: {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section
      className={`rounded-md border border-hairline bg-surface ${className}`}
    >
      {(title || actions) && (
        <header className="flex h-10 items-center justify-between gap-3 border-b border-hairline px-4">
          {title && <h2 className="eyebrow">{title}</h2>}
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={padded ? "p-4" : ""}>{children}</div>
    </section>
  );
}

export type Tone = "neutral" | "good" | "warn" | "serious" | "critical";

const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-mute",
  good: "bg-good",
  warn: "bg-warn",
  serious: "bg-serious",
  critical: "bg-critical",
};

const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-ink2",
  good: "text-good",
  warn: "text-warn",
  serious: "text-serious",
  critical: "text-critical",
};

export function StatusPill({
  tone,
  label,
  pulse = false,
}: {
  tone: Tone;
  label: string;
  pulse?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2 rounded-sm border border-hairline bg-raised px-2.5 py-1">
      <span
        className={`h-2 w-2 rounded-full ${TONE_DOT[tone]} ${pulse ? "pulse-dot" : ""}`}
      />
      <span
        className={`font-display text-[11px] font-bold uppercase tracking-[0.12em] ${TONE_TEXT[tone]}`}
      >
        {label}
      </span>
    </span>
  );
}

export const LINE_STATUS_TONE: Record<LineStatus, Tone> = {
  running: "good",
  paused: "warn",
  fault: "critical",
};

export function LineBadge({ line }: { line: LineId }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="h-2 w-2 rounded-[2px]"
        style={{ background: LINE_COLORS[line] }}
      />
      <span className="font-mono text-[11px] tracking-wide text-ink2">
        {LINE_SHORT[line]}
      </span>
    </span>
  );
}

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const reject = verdict === "reject";
  return (
    <span
      className={`inline-flex items-center rounded-sm px-2 py-0.5 font-display text-[11px] font-bold uppercase tracking-[0.12em] ${
        reject
          ? "bg-critical/15 text-critical"
          : "bg-good/10 text-good"
      }`}
    >
      {reject ? "Reject" : "Pass"}
    </span>
  );
}

export function StatTile({
  label,
  value,
  unit,
  tone = "neutral",
  sub,
  big = false,
}: {
  label: string;
  value: string;
  unit?: string;
  tone?: Tone;
  sub?: string;
  big?: boolean;
}) {
  return (
    <div className="rounded-md border border-hairline bg-surface px-4 py-3">
      <div className="eyebrow">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span
          className={`tnum font-semibold ${big ? "text-[34px] leading-none" : "text-[24px] leading-tight"} ${
            tone === "neutral" ? "text-ink" : TONE_TEXT[tone]
          }`}
        >
          {value}
        </span>
        {unit && <span className="text-[12px] text-mute">{unit}</span>}
      </div>
      {sub && <div className="mt-1 text-[12px] text-mute">{sub}</div>}
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = "ghost",
  disabled = false,
  className = "",
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit";
}) {
  const styles =
    variant === "primary"
      ? "bg-ink text-bg hover:bg-ink2 border-transparent"
      : variant === "danger"
        ? "bg-critical/15 text-critical border-critical/40 hover:bg-critical/25"
        : "bg-transparent text-ink2 border-hairline2 hover:border-ink2 hover:text-ink";
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-8 items-center gap-1.5 rounded-sm border px-3 font-display text-[12px] font-semibold uppercase tracking-[0.08em] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex cursor-pointer select-none items-center gap-2.5">
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-[18px] w-[34px] rounded-full border transition-colors ${
          checked ? "border-accent bg-accent" : "border-hairline2 bg-raised"
        }`}
      >
        <span
          className={`absolute left-0 top-[2px] h-[12px] w-[12px] rounded-full transition-transform ${
            checked ? "translate-x-[17px] bg-ink" : "translate-x-[3px] bg-mute"
          }`}
        />
      </button>
      <span className="text-[12px] text-ink2">{label}</span>
    </label>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  renderOption,
}: {
  options: T[];
  value: T;
  onChange: (v: T) => void;
  renderOption?: (v: T) => ReactNode;
}) {
  return (
    <div className="inline-flex rounded-sm border border-hairline bg-raised p-0.5">
      {options.map((opt) => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          className={`rounded-[3px] px-3 py-1 font-display text-[11px] font-bold uppercase tracking-[0.1em] transition-colors ${
            opt === value
              ? "bg-brand text-ink"
              : "text-mute hover:text-ink2"
          }`}
        >
          {renderOption ? renderOption(opt) : opt}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
}: {
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 py-12 text-center">
      <div className="font-display text-[13px] font-semibold uppercase tracking-[0.1em] text-mute">
        {title}
      </div>
      {hint && <div className="max-w-sm text-[12px] text-faint">{hint}</div>}
    </div>
  );
}
