import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  AnalyticsWindow,
  ClassCount,
  HistBin,
  RatePoint,
  ThroughputPoint,
} from "../../types";
import { DEFECT_COLORS, DEFECT_LABELS } from "../../types";
import { fmtInt, fmtPct } from "../../lib/format";

/* Chart chrome shared by the four analytics panels. Marks carry the series
   color; every piece of text wears a text token. Grid is horizontal only,
   hairline, recessive. */

const AXIS_TICK = {
  fill: "var(--color-mute)",
  fontSize: 10,
  fontFamily: "var(--font-mono)",
} as const;

const CLASS_TICK = {
  fill: "var(--color-ink2)",
  fontSize: 11,
} as const;

const GRID_STROKE = "var(--color-hairline)";
const CROSSHAIR = { stroke: "var(--color-hairline2)", strokeWidth: 1 };
const BAR_CURSOR = { fill: "rgba(242, 234, 224, 0.05)" };
/* neutral histogram fill: ink at low opacity */
const HIST_NEUTRAL = "rgba(242, 234, 224, 0.28)";

/* ---- time ticks: 4 to 6 round local times across the window ---- */

const MIN = 60_000;
const HOUR = 3_600_000;
const TIME_STEPS = [
  5 * MIN,
  10 * MIN,
  15 * MIN,
  30 * MIN,
  HOUR,
  2 * HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  24 * HOUR,
  48 * HOUR,
];

function timeTicks(min: number, max: number, target: number): number[] {
  const span = max - min;
  if (span <= 0) return [min];
  const step =
    TIME_STEPS.find((s) => s >= span / target) ??
    TIME_STEPS[TIME_STEPS.length - 1];
  /* align to round local wall-clock times, not UTC multiples */
  const off = new Date(min).getTimezoneOffset() * MIN;
  const first = Math.ceil((min - off) / step) * step + off;
  const out: number[] = [];
  for (let t = first; t <= max; t += step) out.push(t);
  return out.length > 0 ? out : [min, max];
}

const hhmm = (t: number): string =>
  new Date(t).toLocaleTimeString("en-GB", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  });

const dayHhmm = (t: number): string =>
  `${new Date(t).toLocaleDateString("en-GB", { weekday: "short" })} ${hhmm(t)}`;

/* tooltip timestamp, date plus minutes, no seconds noise */
const stamp = (t: number): string =>
  `${new Date(t).toLocaleDateString("en-GB", { month: "short", day: "2-digit" })} ${hhmm(t)}`;

/* nice-number ticks can land on halves; never round them into a lie */
const fmtRateTick = (v: number): string =>
  fmtPct(v, Number.isInteger(v) ? 0 : 1);
const fmtCountTick = (v: number): string =>
  Number.isInteger(v) ? fmtInt(v) : v.toFixed(1);

/* ---- shared tooltip: raised surface, mute label, tnum ink value ---- */

type TipDatum = Record<string, unknown>;

function ChartTip({
  active,
  payload,
  label,
  heading,
  format,
  unit,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ value?: number | string; payload?: TipDatum }>;
  label?: unknown;
  heading: (label: unknown, datum: TipDatum | undefined) => string;
  format: (v: number) => string;
  unit?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const v = typeof item.value === "number" ? item.value : Number(item.value ?? 0);
  return (
    <div className="rounded-sm border border-hairline2 bg-raised px-2.5 py-1.5 text-[11px]">
      <div className="text-mute">{heading(label, item.payload)}</div>
      <div className="tnum mt-0.5 font-medium text-ink">
        {format(v)}
        {unit ? <span className="ml-1 font-normal text-mute">{unit}</span> : null}
      </div>
    </div>
  );
}

/* ---- single-series time line, used by defect rate and throughput ---- */

function TimeSeriesChart({
  data,
  dataKey,
  window,
  yWidth,
  yTickFormatter,
  tipFormat,
  tipUnit,
}: {
  data: Array<{ t: number }>;
  dataKey: "rate" | "ipm";
  window: AnalyticsWindow;
  yWidth: number;
  yTickFormatter: (v: number) => string;
  tipFormat: (v: number) => string;
  tipUnit?: string;
}) {
  const ticks = useMemo(() => {
    if (data.length === 0) return [];
    return timeTicks(
      data[0].t,
      data[data.length - 1].t,
      window === "7d" ? 7 : 5,
    );
  }, [data, window]);
  const tickFormatter = window === "7d" ? dayHhmm : hhmm;

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID_STROKE} />
        <XAxis
          dataKey="t"
          type="number"
          scale="time"
          domain={["dataMin", "dataMax"]}
          ticks={ticks}
          interval={0}
          tickFormatter={tickFormatter}
          tick={AXIS_TICK}
          axisLine={false}
          tickLine={false}
          tickMargin={8}
        />
        <YAxis
          width={yWidth}
          domain={[0, "auto"]}
          tickCount={5}
          tickFormatter={yTickFormatter}
          tick={AXIS_TICK}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          cursor={CROSSHAIR}
          isAnimationActive={false}
          content={
            <ChartTip
              heading={(l) => stamp(Number(l))}
              format={tipFormat}
              unit={tipUnit}
            />
          }
        />
        <Line
          type="monotone"
          dataKey={dataKey}
          stroke="var(--color-cat1)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          dot={false}
          activeDot={{
            r: 4,
            fill: "var(--color-cat1)",
            stroke: "var(--color-surface)",
            strokeWidth: 2,
          }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function DefectRateChart({
  points,
  window,
}: {
  points: RatePoint[];
  window: AnalyticsWindow;
}) {
  return (
    <TimeSeriesChart
      data={points}
      dataKey="rate"
      window={window}
      yWidth={40}
      yTickFormatter={fmtRateTick}
      tipFormat={(v) => fmtPct(v, 1)}
      tipUnit="rejected"
    />
  );
}

export function ThroughputChart({
  points,
  window,
}: {
  points: ThroughputPoint[];
  window: AnalyticsWindow;
}) {
  return (
    <TimeSeriesChart
      data={points}
      dataKey="ipm"
      window={window}
      yWidth={40}
      yTickFormatter={fmtCountTick}
      tipFormat={fmtInt}
      tipUnit="items/min"
    />
  );
}

/* ---- defect class distribution, horizontal bars with identity fills ---- */

export function ClassDistChart({ rows }: { rows: ClassCount[] }) {
  const data = useMemo(
    () => rows.map((r) => ({ ...r, label: DEFECT_LABELS[r.class] })),
    [rows],
  );
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 4, right: 48, bottom: 4, left: 0 }}
        barCategoryGap={2}
      >
        <XAxis type="number" hide domain={[0, "auto"]} />
        <YAxis
          type="category"
          dataKey="label"
          width={132}
          tick={CLASS_TICK}
          axisLine={false}
          tickLine={false}
          tickMargin={6}
        />
        <Tooltip
          cursor={BAR_CURSOR}
          isAnimationActive={false}
          content={
            <ChartTip
              heading={(l) => String(l)}
              format={fmtInt}
              unit="rejects"
            />
          }
        />
        <Bar
          dataKey="count"
          barSize={14}
          radius={[0, 4, 4, 0]}
          isAnimationActive={false}
        >
          {data.map((r) => (
            <Cell key={r.class} fill={DEFECT_COLORS[r.class]} />
          ))}
          <LabelList
            dataKey="count"
            position="right"
            offset={8}
            formatter={(v) => fmtInt(Number(v))}
            fill="var(--color-ink)"
            fontSize={10}
            fontFamily="var(--font-mono)"
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ---- anomaly score histogram with reject threshold ---- */

export function ScoreHistChart({
  bins,
  threshold,
}: {
  bins: HistBin[];
  threshold: number;
}) {
  const data = useMemo(
    () => bins.map((b) => ({ ...b, x: (b.x0 + b.x1) / 2 })),
    [bins],
  );
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        margin={{ top: 18, right: 12, bottom: 0, left: 0 }}
        barCategoryGap={1}
      >
        <CartesianGrid vertical={false} stroke={GRID_STROKE} />
        <XAxis
          dataKey="x"
          type="number"
          domain={[0, 1]}
          ticks={[0, 0.25, 0.5, 0.75, 1]}
          interval={0}
          tickFormatter={(v: number) => v.toFixed(2)}
          tick={AXIS_TICK}
          axisLine={false}
          tickLine={false}
          tickMargin={8}
        />
        <YAxis
          width={44}
          domain={[0, "auto"]}
          tickCount={4}
          tickFormatter={fmtCountTick}
          tick={AXIS_TICK}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          cursor={BAR_CURSOR}
          isAnimationActive={false}
          content={
            <ChartTip
              heading={(_l, d) =>
                `score ${Number(d?.x0 ?? 0).toFixed(2)} to ${Number(d?.x1 ?? 0).toFixed(2)}`
              }
              format={fmtInt}
              unit="items"
            />
          }
        />
        <Bar dataKey="count" isAnimationActive={false}>
          {data.map((b) => {
            const rejectZone = b.x >= threshold;
            return (
              <Cell
                key={b.x0}
                fill={rejectZone ? "var(--color-critical)" : HIST_NEUTRAL}
                fillOpacity={rejectZone ? 0.75 : 1}
              />
            );
          })}
        </Bar>
        <ReferenceLine
          x={threshold}
          stroke="var(--color-hairline2)"
          label={{
            value: `reject threshold ${threshold.toFixed(2)}`,
            position: threshold > 0.6 ? "insideTopRight" : "insideTopLeft",
            fill: "var(--color-mute)",
            fontSize: 10,
            fontFamily: "var(--font-mono)",
          }}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
