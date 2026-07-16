import { useId, useMemo } from "react";
import type { InspectionEvent } from "../types";
import { DEFECT_COLORS, DEFECT_LABELS, DIAMETER_NOMINAL_MM } from "../types";
import { seededFrom, range } from "../lib/rng";

/* Renders a synthetic camera capture for an event. Deterministic: the same
   event id always draws the same frame, so thumbnails, the live view and the
   detail panel agree. Replace with <img src={event.image_url}> when the real
   capture service exists. */

const W = 320;
const H = 240;

interface Frame {
  cx: number;
  cy: number;
  r: number;
  edge: string; /* cracker outline path */
  chips: { x: number; y: number; rx: number; ry: number; rot: number }[];
  speckles: { x: number; y: number; r: number }[];
  breakWedge: string | null;
  crumbs: { x: number; y: number; r: number }[];
  tint: "pale" | "dark";
  tearPath: string;
  creases: string[];
  glareX: number;
  sealEnd: 1 | -1;
  barsSeed: number[];
}

function blobPath(
  rng: () => number,
  cx: number,
  cy: number,
  r: number,
  wobble: number,
): string {
  const n = 22;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + range(rng, -wobble, wobble));
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  let d = "";
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    d += i === 0 ? `M ${mx} ${my} ` : `Q ${x1} ${y1} ${mx} ${my} `;
  }
  return d + "Z";
}

/* regular scalloped edge, the signature Ritz silhouette */
function scallopPath(cx: number, cy: number, r: number, n = 24): string {
  const valley = r * 0.94;
  const bump = r * 1.08;
  let d = "";
  for (let i = 0; i < n; i++) {
    const a1 = (i / n) * Math.PI * 2;
    const am = ((i + 0.5) / n) * Math.PI * 2;
    const a2 = (((i + 1) % n) / n) * Math.PI * 2;
    const p1 = `${(cx + Math.cos(a1) * valley).toFixed(1)} ${(cy + Math.sin(a1) * valley).toFixed(1)}`;
    const c = `${(cx + Math.cos(am) * bump).toFixed(1)} ${(cy + Math.sin(am) * bump).toFixed(1)}`;
    const p2 = `${(cx + Math.cos(a2) * valley).toFixed(1)} ${(cy + Math.sin(a2) * valley).toFixed(1)}`;
    if (i === 0) d += `M ${p1} `;
    d += `Q ${c} ${p2} `;
  }
  return d + "Z";
}

function jaggedLine(
  rng: () => number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments: number,
  amp: number,
): string {
  const pts: [number, number][] = [[x1, y1]];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const nx = x1 + (x2 - x1) * t + range(rng, -amp, amp);
    const ny = y1 + (y2 - y1) * t + range(rng, -amp, amp);
    pts.push([nx, ny]);
  }
  pts.push([x2, y2]);
  return "M " + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L ");
}

function buildFrame(ev: InspectionEvent): Frame {
  const rng = seededFrom(ev.id);
  const cx = W / 2 + range(rng, -14, 14);
  const cy = H / 2 + range(rng, -8, 8);

  const dia = ev.detections.find((d) => d.measurements?.diameter_mm)
    ?.measurements?.diameter_mm;
  const scale = dia ? dia / DIAMETER_NOMINAL_MM : 1;
  const r = 60 * scale;

  const chips = Array.from({ length: 9 + Math.floor(rng() * 5) }, () => {
    const a = rng() * Math.PI * 2;
    const dist = rng() * r * 0.72;
    return {
      x: cx + Math.cos(a) * dist,
      y: cy + Math.sin(a) * dist,
      rx: range(rng, 3, 6.5),
      ry: range(rng, 2.4, 5),
      rot: rng() * 180,
    };
  });
  const speckles = Array.from({ length: 26 }, () => {
    const a = rng() * Math.PI * 2;
    const dist = rng() * r * 0.9;
    return {
      x: cx + Math.cos(a) * dist,
      y: cy + Math.sin(a) * dist,
      r: range(rng, 0.5, 1.4),
    };
  });

  const classes = ev.detections.map((d) => d.class);
  let breakWedge: string | null = null;
  const crumbs: Frame["crumbs"] = [];
  if (classes.includes("broken") || classes.includes("half_cookie")) {
    const half = classes.includes("half_cookie");
    const start = rng() * Math.PI * 2;
    const span = half ? Math.PI : range(rng, 0.9, 1.5);
    const pts: string[] = [`M ${cx} ${cy}`];
    const edgeSteps = 7;
    for (let i = 0; i <= edgeSteps; i++) {
      const a = start + (span * i) / edgeSteps;
      const rr = r * 1.15 * (1 + range(rng, -0.08, 0.08));
      pts.push(`L ${cx + Math.cos(a) * rr} ${cy + Math.sin(a) * rr}`);
    }
    breakWedge = pts.join(" ") + " Z";
    const mid = start + span / 2;
    for (let i = 0; i < 6; i++) {
      crumbs.push({
        x: cx + Math.cos(mid + range(rng, -0.5, 0.5)) * r * range(rng, 0.75, 1.35),
        y: cy + Math.sin(mid + range(rng, -0.5, 0.5)) * r * range(rng, 0.75, 1.35),
        r: range(rng, 1.5, 4),
      });
    }
  }

  const wrapTop = cy - 44;
  const tearY = wrapTop + range(rng, 8, 72);
  const tearX = cx + range(rng, -70, 30);

  return {
    cx,
    cy,
    r,
    edge: blobPath(rng, cx, cy, r, 0.045),
    chips,
    speckles,
    breakWedge,
    crumbs,
    tint: rng() > 0.5 ? "pale" : "dark",
    tearPath: jaggedLine(rng, tearX, tearY, tearX + range(rng, 26, 55), tearY + range(rng, -12, 14), 6, 4),
    creases: Array.from({ length: 6 }, () => {
      const sx = cx + range(rng, -60, 40);
      const sy = wrapTop + range(rng, 10, 70);
      return `M ${sx} ${sy} q ${range(rng, 6, 22)} ${range(rng, -14, 14)} ${range(rng, 18, 44)} ${range(rng, -8, 10)}`;
    }),
    glareX: range(rng, -6, 6),
    sealEnd: rng() > 0.5 ? 1 : -1,
    barsSeed: Array.from({ length: 14 }, () => rng()),
  };
}

function Overlays({
  ev,
  uid,
  heatmap,
  boxes,
}: {
  ev: InspectionEvent;
  uid: string;
  heatmap: boolean;
  boxes: boolean;
}) {
  return (
    <>
      {heatmap &&
        (ev.verdict === "reject" ? (
          ev.detections.map((d, i) => {
            const [x, y, w, h] = d.bbox;
            const bx = (x + w / 2) * W;
            const by = (y + h / 2) * H;
            return (
              <ellipse
                key={`hm${i}`}
                cx={bx}
                cy={by}
                rx={Math.max(30, w * W * 0.8)}
                ry={Math.max(24, h * H * 0.8)}
                fill={`url(#hot-${uid})`}
                filter={`url(#blur-${uid})`}
                style={{ mixBlendMode: "screen" }}
              />
            );
          })
        ) : (
          <ellipse
            cx={W / 2}
            cy={H / 2}
            rx={90}
            ry={64}
            fill={`url(#cool-${uid})`}
            filter={`url(#blur-${uid})`}
            style={{ mixBlendMode: "screen" }}
          />
        ))}
      {boxes &&
        ev.detections.map((d, i) => {
          const [x, y, w, h] = d.bbox;
          const bx = x * W;
          const by = y * H;
          const bw = w * W;
          const bh = h * H;
          const color = DEFECT_COLORS[d.class];
          return (
            <g key={`bb${i}`}>
              <rect
                x={bx}
                y={by}
                width={bw}
                height={bh}
                fill="none"
                stroke={color}
                strokeWidth={1.4}
                opacity={0.95}
              />
              <rect x={bx} y={by - 11} width={Math.min(150, 12 + (DEFECT_LABELS[d.class].length + 4) * 5.4)} height={11} fill={color} />
              <text
                x={bx + 3}
                y={by - 2.8}
                fontFamily="IBM Plex Mono, monospace"
                fontSize={7.5}
                fontWeight={600}
                fill="#100d0b"
              >
                {DEFECT_LABELS[d.class].toUpperCase()} {(d.confidence * 100).toFixed(0)}
              </text>
            </g>
          );
        })}
    </>
  );
}

export function CookieSnapshot({
  event,
  heatmap = false,
  boxes = false,
  className = "",
}: {
  event: InspectionEvent;
  heatmap?: boolean;
  boxes?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const f = useMemo(() => buildFrame(event), [event.id]);
  const classes = event.detections.map((d) => d.class);
  /* ritz crackers and oreos are round baked items drawn as a disc; chips ahoy
     is a wrapped package drawn as a film bag */
  const isDisc =
    event.line === "ritz_crackers" || event.line === "oreo_cookies";
  const isRitz = event.line === "ritz_crackers";
  const crumbFill = isRitz ? "#b58335" : "#3c2b1c";

  /* real capture from the inference backend: a per-cracker crop. With the
     heatmap toggle on, swap to the server-rendered defect heatmap when the
     event has one (rejects only). */
  if (!event.image_url.startsWith("mock://")) {
    const src =
      heatmap && event.heatmap_url && event.heatmap_url !== event.image_url
        ? event.heatmap_url
        : event.image_url;
    return (
      <img
        src={src}
        alt={`Inspection capture, ${event.verdict}`}
        className={`${className} object-cover`}
        loading="lazy"
      />
    );
  }

  const wrapX = f.cx - 102;
  const wrapY = f.cy - 44;
  const wrapW = 204;
  const wrapH = 88;
  const bcX = wrapX + wrapW - 52;
  const bcY = wrapY + wrapH - 30;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      role="img"
      aria-label={`Inspection capture, ${event.verdict}`}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        {/* ritz cracker: buttery golden disc */}
        <radialGradient id={`cracker-${uid}`} cx="42%" cy="38%">
          <stop offset="0%" stopColor="#ecc272" />
          <stop offset="65%" stopColor="#d5a049" />
          <stop offset="100%" stopColor="#b07c2c" />
        </radialGradient>
        {/* oreo wafer: dark cocoa disc */}
        <radialGradient id={`cookie-${uid}`} cx="42%" cy="38%">
          <stop offset="0%" stopColor="#2e2013" />
          <stop offset="70%" stopColor="#1c120a" />
          <stop offset="100%" stopColor="#100904" />
        </radialGradient>
        {/* chips ahoy bag: red film */}
        <linearGradient id={`wrap-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d23a2e" />
          <stop offset="55%" stopColor="#ad2220" />
          <stop offset="100%" stopColor="#851515" />
        </linearGradient>
        <radialGradient id={`vig-${uid}`} cx="50%" cy="50%" r="72%">
          <stop offset="55%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.55" />
        </radialGradient>
        <radialGradient id={`hot-${uid}`}>
          <stop offset="0%" stopColor="#ff2d1a" stopOpacity="0.75" />
          <stop offset="45%" stopColor="#ff9d1f" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#ffdf3f" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`cool-${uid}`}>
          <stop offset="0%" stopColor="#2c6fd1" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#2c6fd1" stopOpacity="0" />
        </radialGradient>
        {/* charring on a golden cracker: dark brown core fading out */}
        <radialGradient id={`burn-${uid}`}>
          <stop offset="0%" stopColor="#1c0d03" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#3a2008" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#4a2a10" stopOpacity="0" />
        </radialGradient>
        {/* scorch on a dark wafer reads as an ashy gray bloom */}
        <radialGradient id={`burnw-${uid}`}>
          <stop offset="0%" stopColor="#8d8072" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#4f453a" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <filter id={`blur-${uid}`}>
          <feGaussianBlur stdDeviation="7" />
        </filter>
        {f.breakWedge && (
          <clipPath id={`break-${uid}`}>
            <path
              d={`M -10 -10 H ${W + 10} V ${H + 10} H -10 Z ${f.breakWedge}`}
              clipRule="evenodd"
            />
          </clipPath>
        )}
      </defs>

      {/* conveyor belt */}
      <rect width={W} height={H} fill="#080b10" />
      {Array.from({ length: 9 }, (_, i) => (
        <line
          key={i}
          x1={i * 40 - 10}
          y1={0}
          x2={i * 40 - 10}
          y2={H}
          stroke="#111722"
          strokeWidth={2}
        />
      ))}
      <line x1={0} y1={26} x2={W} y2={26} stroke="#1a2433" strokeWidth={3} />
      <line x1={0} y1={214} x2={W} y2={214} stroke="#1a2433" strokeWidth={3} />

      {isDisc ? (
        <g clipPath={f.breakWedge ? `url(#break-${uid})` : undefined}>
          {isRitz ? (
          <>
          {/* ritz cracker: shadow, scalloped golden disc, docking holes, salt */}
          <ellipse cx={f.cx + 4} cy={f.cy + 6} rx={f.r * 1.06} ry={f.r * 1.02} fill="#000" opacity={0.5} />
          {(() => {
            const edge = scallopPath(f.cx, f.cy, f.r);
            return (
              <>
                <path d={edge} fill={`url(#cracker-${uid})`} />
                {/* toasted rim just inside the scallops */}
                <circle cx={f.cx} cy={f.cy} r={f.r * 0.88} fill="none" stroke="#a06a24" strokeWidth={4.5} opacity={0.45} />
                {/* toast blotches */}
                {f.chips.map((c, i) => (
                  <ellipse key={`tb${i}`} cx={c.x} cy={c.y} rx={c.rx * 1.3} ry={c.ry * 1.3} fill="#b5822f" opacity={0.3} transform={`rotate(${c.rot} ${c.x} ${c.y})`} />
                ))}
                {/* seven docking holes */}
                {[[0, 0], ...Array.from({ length: 6 }, (_, i) => {
                  const a = (i / 6) * Math.PI * 2 + 0.5;
                  return [Math.cos(a) * f.r * 0.48, Math.sin(a) * f.r * 0.48];
                })].map(([dx, dy], i) => (
                  <g key={`hole${i}`}>
                    <circle cx={f.cx + dx} cy={f.cy + dy} r={3} fill="#7c5520" />
                    <circle cx={f.cx + dx - 0.7} cy={f.cy + dy - 0.7} r={1.2} fill="#5e3f15" />
                  </g>
                ))}
                {/* salt flecks */}
                {f.speckles.map((s, i) => (
                  <circle key={`sp${i}`} cx={s.x} cy={s.y} r={s.r * 0.9} fill="#fff3d4" opacity={0.75} />
                ))}
                {classes.includes("burnt") && (
                  <>
                    <path d={edge} fill="#3a2008" opacity={0.28} />
                    <ellipse
                      cx={f.cx + f.r * 0.35}
                      cy={f.cy - f.r * 0.2}
                      rx={f.r * 0.85}
                      ry={f.r * 0.7}
                      fill={`url(#burn-${uid})`}
                    />
                  </>
                )}
                {classes.includes("color_deviation") && (
                  <path
                    d={edge}
                    fill={f.tint === "pale" ? "#f2e2b4" : "#6b4416"}
                    opacity={f.tint === "pale" ? 0.5 : 0.55}
                  />
                )}
              </>
            );
          })()}
          </>
          ) : (
          <>
          {/* oreo wafer: shadow, cocoa disc, embossed pattern */}
          <ellipse cx={f.cx + 4} cy={f.cy + 6} rx={f.r * 1.02} ry={f.r * 0.98} fill="#000" opacity={0.5} />
          <path d={f.edge} fill={`url(#cookie-${uid})`} />
          {f.speckles.map((s, i) => (
            <circle key={`sp${i}`} cx={s.x} cy={s.y} r={s.r} fill="#54402a" opacity={0.35} />
          ))}
          {/* embossed outer ridge */}
          <circle cx={f.cx} cy={f.cy} r={f.r * 0.9} fill="none" stroke="#120a04" strokeWidth={3.2} opacity={0.8} />
          <circle cx={f.cx} cy={f.cy} r={f.r * 0.84} fill="none" stroke="#5c4831" strokeWidth={1.6} opacity={0.9} />
          {/* radial dashes around the rim */}
          {Array.from({ length: 18 }, (_, i) => {
            const a = (i / 18) * Math.PI * 2;
            return (
              <line
                key={`em${i}`}
                x1={f.cx + Math.cos(a) * f.r * 0.62}
                y1={f.cy + Math.sin(a) * f.r * 0.62}
                x2={f.cx + Math.cos(a) * f.r * 0.76}
                y2={f.cy + Math.sin(a) * f.r * 0.76}
                stroke="#120a04"
                strokeWidth={2.4}
                opacity={0.75}
              />
            );
          })}
          {/* inner floret ring and hub */}
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2 + 0.26;
            return (
              <circle
                key={`fl${i}`}
                cx={f.cx + Math.cos(a) * f.r * 0.42}
                cy={f.cy + Math.sin(a) * f.r * 0.42}
                r={2.4}
                fill="#120a04"
                opacity={0.7}
              />
            );
          })}
          <circle cx={f.cx} cy={f.cy} r={f.r * 0.18} fill="none" stroke="#5c4831" strokeWidth={1.6} opacity={0.85} />
          {classes.includes("burnt") && (
            <>
              <path d={f.edge} fill="#000" opacity={0.3} />
              <ellipse
                cx={f.cx + f.r * 0.35}
                cy={f.cy - f.r * 0.2}
                rx={f.r * 0.8}
                ry={f.r * 0.65}
                fill={`url(#burnw-${uid})`}
              />
            </>
          )}
          {classes.includes("color_deviation") && (
            <path
              d={f.edge}
              fill={f.tint === "pale" ? "#a98f6b" : "#000"}
              opacity={f.tint === "pale" ? 0.42 : 0.45}
            />
          )}
          </>
          )}
        </g>
      ) : (
        <g>
          {/* wrapper shadow and film */}
          <rect x={wrapX + 5} y={wrapY + 7} width={wrapW} height={wrapH} rx={14} fill="#000" opacity={0.5} />
          {/* crimped ends */}
          {[wrapX - 14, wrapX + wrapW].map((ex, side) => (
            <g key={`end${side}`}>
              <rect x={ex} y={wrapY + 12} width={14} height={wrapH - 24} fill="#851515" rx={3} />
              {[0, 1, 2, 3].map((i) => (
                <line
                  key={i}
                  x1={ex + 3 + i * 3}
                  y1={wrapY + 14}
                  x2={ex + 3 + i * 3}
                  y2={wrapY + wrapH - 14}
                  stroke="#5f0e0e"
                  strokeWidth={1.2}
                />
              ))}
            </g>
          ))}
          <rect x={wrapX} y={wrapY} width={wrapW} height={wrapH} rx={14} fill={`url(#wrap-${uid})`} />
          {/* sheen */}
          <path
            d={`M ${wrapX + 26 + f.glareX} ${wrapY} L ${wrapX + 58 + f.glareX} ${wrapY} L ${wrapX + 38 + f.glareX} ${wrapY + wrapH} L ${wrapX + 10 + f.glareX} ${wrapY + wrapH} Z`}
            fill="#fff"
            opacity={0.09}
          />
          {/* brand oval: blue CHIPS AHOY! on a cream badge */}
          <ellipse cx={f.cx - 16} cy={f.cy} rx={54} ry={21} fill="#f6f1e6" />
          <ellipse cx={f.cx - 16} cy={f.cy} rx={54} ry={21} fill="none" stroke="#14418f" strokeWidth={2.5} />
          <text
            x={f.cx - 16}
            y={f.cy + 4.5}
            textAnchor="middle"
            fontFamily="Archivo, sans-serif"
            fontSize={12}
            fontWeight={800}
            fontStyle="italic"
            letterSpacing={0.5}
            fill="#14418f"
          >
            CHIPS AHOY!
          </text>
          {/* barcode */}
          <rect x={bcX} y={bcY} width={44} height={24} rx={2} fill="#f4f1ea" />
          {f.barsSeed.map((s, i) => (
            <rect
              key={`bar${i}`}
              x={bcX + 3 + i * 2.8}
              y={bcY + 3}
              width={s > 0.55 ? 1.9 : 1}
              height={14}
              fill="#141312"
            />
          ))}
          <text x={bcX + 22} y={bcY + 22} textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize={4.5} fill="#141312">
            7 622300 336738
          </text>

          {classes.includes("cut") && (
            <g>
              <path d={f.tearPath} stroke="#0d0a08" strokeWidth={5} fill="none" strokeLinejoin="round" />
              <path d={f.tearPath} stroke="#e9e4d8" strokeWidth={1.6} fill="none" strokeLinejoin="round" opacity={0.9} />
            </g>
          )}
          {classes.includes("crush") && (
            <g stroke="#5f0e0e" strokeWidth={1.6} fill="none" opacity={0.9}>
              {f.creases.map((d, i) => (
                <path key={`cr${i}`} d={d} />
              ))}
            </g>
          )}
          {classes.includes("scuff") && (
            <g>
              <ellipse cx={f.cx + 38} cy={f.cy - 16} rx={26} ry={13} fill="#e9e4d8" opacity={0.35} filter={`url(#blur-${uid})`} />
              {[0, 1, 2, 3, 4].map((i) => (
                <line
                  key={`sf${i}`}
                  x1={f.cx + 16 + i * 9}
                  y1={f.cy - 28}
                  x2={f.cx + 24 + i * 9}
                  y2={f.cy - 4}
                  stroke="#f4f1ea"
                  strokeWidth={1.5}
                  opacity={0.75}
                />
              ))}
            </g>
          )}
          {classes.includes("open_flap") && (
            <g>
              {(() => {
                const ex = f.sealEnd === 1 ? wrapX + wrapW : wrapX - 14;
                return (
                  <>
                    <rect x={ex} y={wrapY + 30} width={14} height={26} fill="#080b10" />
                    <path
                      d={`M ${ex + (f.sealEnd === 1 ? 14 : 0)} ${wrapY + 32} q ${f.sealEnd * 16} 6 ${f.sealEnd * 12} 22 l ${-f.sealEnd * 8} -4 Z`}
                      fill="#e0574d"
                      opacity={0.9}
                    />
                  </>
                );
              })()}
            </g>
          )}
        </g>
      )}

      {/* crumbs outside the clip so they sit on the belt */}
      {f.crumbs.map((c, i) => (
        <circle key={`cb${i}`} cx={c.x} cy={c.y} r={c.r} fill={crumbFill} opacity={0.95} />
      ))}

      <rect width={W} height={H} fill={`url(#vig-${uid})`} />
      <Overlays ev={event} uid={uid} heatmap={heatmap} boxes={boxes} />
    </svg>
  );
}
