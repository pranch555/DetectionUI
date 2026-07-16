/* Thin horizontal meter. Neutral fill by default; tone carries meaning
   (warn or critical) only when a limit is threatened or breached. */

export type MeterTone = "neutral" | "warn" | "critical";

const FILL: Record<MeterTone, string> = {
  neutral: "bg-mute",
  warn: "bg-warn",
  critical: "bg-critical",
};

export function MeterBar({
  ratio,
  tone = "neutral",
  className = "",
}: {
  ratio: number;
  tone?: MeterTone;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <div
      className={`h-1 w-full overflow-hidden rounded-full bg-overlay ${className}`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ${FILL[tone]}`}
        style={{ width: `${pct.toFixed(1)}%` }}
      />
    </div>
  );
}
