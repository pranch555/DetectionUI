/* Formatting helpers. All numeric output should go through these so the
   dashboard reads consistently everywhere. */

export const fmtInt = (n: number): string =>
  Math.round(n).toLocaleString("en-US");

export const fmtPct = (n: number, digits = 1): string =>
  `${n.toFixed(digits)}%`;

export const fmtScore = (n: number): string => n.toFixed(3);

export const fmtConfidence = (n: number): string => `${(n * 100).toFixed(0)}%`;

export const fmtMs = (n: number): string =>
  n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${n.toFixed(1)} ms`;

export const fmtMm = (n: number): string => `${n.toFixed(1)} mm`;

export const fmtTemp = (n: number): string => `${n.toFixed(1)} C`;

export const fmtMem = (usedMb: number, totalMb: number): string =>
  `${(usedMb / 1024).toFixed(1)} / ${(totalMb / 1024).toFixed(0)} GB`;

export const fmtClock = (ts: number): string =>
  new Date(ts).toLocaleTimeString("en-GB", { hour12: false });

export const fmtTime = (ts: number): string =>
  new Date(ts).toLocaleTimeString("en-GB", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

export const fmtDateTime = (ts: number): string => {
  const d = new Date(ts);
  const date = d.toLocaleDateString("en-GB", { month: "short", day: "2-digit" });
  return `${date} ${fmtTime(ts)}`;
};

export const timeAgo = (ts: number, now = Date.now()): string => {
  const s = Math.max(0, Math.floor((now - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m ago`;
  return `${Math.floor(h / 24)}d ago`;
};
