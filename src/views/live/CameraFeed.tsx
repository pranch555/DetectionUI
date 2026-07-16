import { useEffect, useMemo, useRef, useState } from "react";
import { CookieSnapshot } from "../../components/CookieSnapshot";
import { EmptyState, Panel, Toggle, VerdictBadge } from "../../components/ui";
import { useAppStore } from "../../store/useAppStore";
import { DEFECT_COLORS, DEFECT_LABELS } from "../../types";
import { fmtClock, fmtScore, fmtTime } from "../../lib/format";
import { CAMERA_ID, topDetection, useNow, useReducedMotion } from "./shared";
import { LiveOverlays, StreamLayer, WebcamLayer } from "./LiveSource";
import lttsLogo from "../../assets/ltts-logo-white.svg";

/* The hero: most recent event for the selected line dressed as a live
   machine vision camera. Registration brackets, reticle, HUD, REC dot,
   verdict bar, and a brief verdict flash on each new frame. */

function FrameClock() {
  const now = useNow(1000);
  return <span className="tnum">{fmtClock(now)}</span>;
}

function CornerBrackets() {
  const base = "pointer-events-none absolute h-6 w-6 border-ink/50";
  return (
    <>
      <span className={`${base} left-2 top-2 border-l border-t`} />
      <span className={`${base} right-2 top-2 border-r border-t`} />
      <span className={`${base} bottom-2 left-2 border-b border-l`} />
      <span className={`${base} bottom-2 right-2 border-b border-r`} />
    </>
  );
}

function Reticle() {
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2">
      <span className="absolute left-1/2 top-1/2 h-px w-9 -translate-x-1/2 -translate-y-1/2 bg-ink/25" />
      <span className="absolute left-1/2 top-1/2 h-9 w-px -translate-x-1/2 -translate-y-1/2 bg-ink/25" />
      <span className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink/20" />
    </div>
  );
}

export function CameraFeed({ className = "" }: { className?: string }) {
  const line = useAppStore((s) => s.line);
  const recentEvents = useAppStore((s) => s.recentEvents);
  const lineStates = useAppStore((s) => s.lineStates);
  const connections = useAppStore((s) => s.connections);
  const health = useAppStore((s) => s.health);
  const thresholds = useAppStore((s) => s.thresholds);
  const overlays = useAppStore((s) => s.overlays);
  const setOverlay = useAppStore((s) => s.setOverlay);
  const feed = useAppStore((s) => s.feed);

  const event = useMemo(
    () => recentEvents.find((e) => e.line === line),
    [recentEvents, line],
  );
  const status = lineStates[line];
  const running = status === "running";
  const live = running && connections.edge;
  const fps = health.find((h) => h.device === "modalix")?.fps ?? 0;
  const threshold = thresholds[line];
  const top = event ? topDetection(event) : undefined;

  /* Flash a 2px inner border on each new frame, verdict colored. Skipped on
     mount, on line switch, and under prefers-reduced-motion. */
  const reducedMotion = useReducedMotion();
  const [flash, setFlash] = useState<"pass" | "reject" | null>(null);
  const seenId = useRef<string | null>(null);
  const seenLine = useRef(line);
  useEffect(() => {
    if (!event) return;
    if (seenId.current === event.id) return;
    const firstFrame = seenId.current === null;
    const lineChanged = seenLine.current !== line;
    seenId.current = event.id;
    seenLine.current = line;
    if (firstFrame || lineChanged || reducedMotion) return;
    setFlash(event.verdict);
    const t = window.setTimeout(() => setFlash(null), 650);
    return () => window.clearTimeout(t);
  }, [event, line, reducedMotion]);

  return (
    <Panel
      title={`Live camera ${CAMERA_ID[line]}`}
      padded={false}
      className={className}
      actions={
        <>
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
        </>
      }
    >
      <div className="relative overflow-hidden rounded-b-md">
        <div className="relative aspect-[4/3] max-h-[calc(100vh-21rem)] w-full overflow-hidden bg-bg">
          {/* frame content, dimmed when the line is not running */}
          <div
            className={`absolute inset-0 transition-opacity ${
              running ? "" : "opacity-40 grayscale"
            }`}
          >
            {feed.source === "webcam" ? (
              <>
                <WebcamLayer />
                {event && (
                  <LiveOverlays
                    event={event}
                    heatmap={overlays.heatmap}
                    boxes={overlays.boxes}
                  />
                )}
              </>
            ) : feed.source === "stream" ? (
              <>
                <StreamLayer url={feed.streamUrl} />
                {event && (
                  <LiveOverlays
                    event={event}
                    heatmap={overlays.heatmap}
                    boxes={overlays.boxes}
                  />
                )}
              </>
            ) : event ? (
              <CookieSnapshot
                event={event}
                heatmap={overlays.heatmap}
                boxes={overlays.boxes}
                className="h-full w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center">
                <EmptyState
                  title="Waiting for first capture"
                  hint="Frames appear here as soon as the inspection stream delivers an event."
                />
              </div>
            )}

            <CornerBrackets />
            <Reticle />

            {/* HUD, top left */}
            <div className="absolute left-4 top-4 flex flex-col gap-0.5 rounded-sm bg-bg/55 px-2 py-1 font-mono text-[10px] leading-[14px] text-ink/85 backdrop-blur-[2px]">
              <span className="tracking-[0.1em]">{CAMERA_ID[line]}</span>
              <span className="tracking-[0.1em] text-ink/60">
                SRC{" "}
                {feed.source === "webcam"
                  ? "WEBCAM"
                  : feed.source === "stream"
                    ? "EDGE STREAM"
                    : "SIMULATOR"}
              </span>
              <span className="tnum">{fps.toFixed(1)} FPS</span>
              <FrameClock />
            </div>

            {/* brand watermark + REC dot, top right */}
            <div className="absolute right-4 top-4 flex items-center gap-2 rounded-sm bg-bg/55 px-2 py-1 backdrop-blur-[2px]">
              <img
                src={lttsLogo}
                alt="LTTS"
                className="h-[13px] w-auto opacity-90"
              />
              <span className="h-3.5 w-px bg-hairline2" />
              <span
                className={`h-2 w-2 rounded-full ${
                  live ? "bg-good pulse-dot" : "bg-critical"
                }`}
              />
              <span
                className={`font-display text-[10px] font-bold tracking-[0.18em] ${
                  live ? "text-good" : "text-critical"
                }`}
              >
                {live ? "LIVE" : "STALLED"}
              </span>
            </div>

            {/* verdict bar, bottom of frame */}
            {event && (
              <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 border-t border-hairline bg-bg/75 px-4 py-2 backdrop-blur-[2px]">
                <VerdictBadge verdict={event.verdict} />
                <span className="font-mono text-[11px] text-mute">
                  score{" "}
                  <span className="tnum text-ink">
                    {fmtScore(event.anomaly_score)}
                  </span>{" "}
                  / thr{" "}
                  <span className="tnum text-ink2">{fmtScore(threshold)}</span>
                </span>
                {event.verdict === "reject" && top && (
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-[2px]"
                      style={{ background: DEFECT_COLORS[top.class] }}
                    />
                    <span className="truncate font-mono text-[11px] text-ink2">
                      {DEFECT_LABELS[top.class]}
                    </span>
                  </span>
                )}
                <span className="tnum ml-auto font-mono text-[10px] text-mute">
                  {fmtTime(event.timestamp)}
                </span>
              </div>
            )}
          </div>

          {/* verdict flash */}
          {flash && (
            <div
              className={`pointer-events-none absolute inset-0 border-2 ${
                flash === "reject" ? "border-critical" : "border-good"
              }`}
            />
          )}

          {/* paused or fault takeover */}
          {status !== "running" && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-bg/60 px-6 text-center">
              <div
                className={`font-display text-[26px] font-bold uppercase leading-tight tracking-[0.22em] ${
                  status === "fault" ? "text-critical" : "text-warn"
                }`}
              >
                {status === "fault"
                  ? "Line fault - conveyor stopped"
                  : "Line paused"}
              </div>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
