import { HISTORY_CAPACITY } from "./useLatencyHistory";

/* Hand rolled SVG sparkline. Fixed viewport so the row never reflows;
   samples march in from the right at fixed spacing until the buffer
   fills. Stroke is ink at 60 percent, per the telemetry style. */

export function Sparkline({
  values,
  width = 120,
  height = 28,
  maxSamples = HISTORY_CAPACITY,
}: {
  values: number[];
  width?: number;
  height?: number;
  maxSamples?: number;
}) {
  let points = "";
  if (values.length >= 2) {
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pad = 2;
    const step = width / (maxSamples - 1);
    const x0 = width - (values.length - 1) * step;
    points = values
      .map((v, i) => {
        const x = x0 + i * step;
        const y = pad + (1 - (v - min) / span) * (height - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0"
      aria-hidden="true"
    >
      {points ? (
        <polyline
          points={points}
          fill="none"
          stroke="var(--color-ink)"
          strokeOpacity={0.6}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </svg>
  );
}
