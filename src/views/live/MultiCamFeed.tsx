import { useEffect, useRef, useState } from "react";
import { EmptyState, Panel } from "../../components/ui";
import { fmtClock } from "../../lib/format";
import { useAppStore } from "../../store/useAppStore";
import { useNow } from "./shared";
import lttsLogo from "../../assets/ltts-logo-white.svg";

/* Chips Ahoy packaging line camera grid.

   CAM-01 is the shared top-down inspection camera: the BACKEND owns that
   device and runs whichever line's model the operator selected (ritz, oreo
   or chips ahoy) on its frames. Tile one therefore renders the backend's
   annotated MJPEG stream - opening CAM-01 here via getUserMedia would steal
   the device from the backend and blank every line's inference.

   CAM-02 / CAM-03 are the side cameras used only by this line. The browser
   opens those directly: discovery probes each video device in turn and skips
   any that fail to open (the busy one is the backend's CAM-01), so the two
   side tiles only ever claim the free cameras. Probing waits until the
   backend reports its camera is up (line state "running") so a page opened
   during backend startup cannot race it for CAM-01. */

const SIDE_SLOTS = 2;
const SIDE_IDS = ["CAM-02 SIDE", "CAM-03 SIDE"];
/* if the backend never comes up, probe anyway after this long so the side
   cameras still work while the edge device is down */
const BACKEND_GRACE_MS = 15000;

interface SideCam {
  stream: MediaStream;
  label: string;
}

function TileClock() {
  const now = useNow(1000);
  return <span className="tnum">{fmtClock(now)}</span>;
}

function TileError({ message }: { message: string }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-bg px-6 text-center">
      <div>
        <div className="font-display text-[12px] font-bold uppercase tracking-[0.12em] text-warn">
          No signal
        </div>
        <p className="mt-1.5 text-[11px] text-mute">{message}</p>
      </div>
    </div>
  );
}

function TileChrome({
  id,
  live,
  name,
  children,
}: {
  id: string;
  live: boolean;
  name?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-md border border-hairline bg-bg">
      {children}

      {/* corner brackets */}
      <span className="pointer-events-none absolute left-1.5 top-1.5 h-4 w-4 border-l border-t border-ink/50" />
      <span className="pointer-events-none absolute right-1.5 top-1.5 h-4 w-4 border-r border-t border-ink/50" />
      <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-4 w-4 border-b border-l border-ink/50" />
      <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-4 w-4 border-b border-r border-ink/50" />

      {/* HUD, top left */}
      <div className="absolute left-2.5 top-2.5 flex flex-col gap-0.5 rounded-sm bg-bg/55 px-2 py-1 font-mono text-[10px] leading-[13px] text-ink/85 backdrop-blur-[2px]">
        <span className="tracking-[0.1em]">{id}</span>
        <TileClock />
      </div>

      {/* REC dot, top right */}
      <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 rounded-sm bg-bg/55 px-2 py-1 backdrop-blur-[2px]">
        <span
          className={`h-1.5 w-1.5 rounded-full ${live ? "bg-good pulse-dot" : "bg-critical"}`}
        />
        <span
          className={`font-display text-[9px] font-bold tracking-[0.16em] ${live ? "text-good" : "text-critical"}`}
        >
          {live ? "LIVE" : "OFF"}
        </span>
      </div>

      {/* device name, bottom */}
      {name && (
        <div className="absolute inset-x-0 bottom-0 truncate border-t border-hairline bg-bg/70 px-2.5 py-1 font-mono text-[10px] text-ink2 backdrop-blur-[2px]">
          {name}
        </div>
      )}
    </div>
  );
}

/* Tile one: the backend's annotated inference stream off the shared
   top-down camera. Picture and boxes come straight from the model server. */
function StreamTile() {
  const streamUrl = useAppStore((s) => s.feed.streamUrl);
  const running = useAppStore(
    (s) => s.lineStates.chips_ahoy_packaging === "running",
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [streamUrl]);

  return (
    <TileChrome
      id="CAM-01 TOP-DOWN"
      live={running && !failed}
      name="Edge inference stream (shared by all lines)"
    >
      {!failed && (
        <img
          src={streamUrl}
          alt="Top-down inspection stream"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      {failed && (
        <TileError
          message={`Stream unreachable at ${streamUrl}. Check that the model backend is running.`}
        />
      )}
    </TileChrome>
  );
}

/* One side camera rendered from the MediaStream discovery handed it. */
function SideTile({ slot, cam }: { slot: number; cam: SideCam }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = cam.stream;
      void videoRef.current.play().catch(() => {});
    }
  }, [cam]);
  return (
    <TileChrome id={SIDE_IDS[slot]} live name={cam.label}>
      <video
        ref={videoRef}
        muted
        playsInline
        className="absolute inset-0 h-full w-full object-cover"
      />
    </TileChrome>
  );
}

function PlaceholderTile({ slot, message }: { slot: number; message: string }) {
  return (
    <TileChrome id={SIDE_IDS[slot]} live={false}>
      <TileError message={message} />
    </TileChrome>
  );
}

export function MultiCamFeed({ className = "" }: { className?: string }) {
  const chipsRunning = useAppStore(
    (s) => s.lineStates.chips_ahoy_packaging === "running",
  );
  const [cams, setCams] = useState<SideCam[] | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [graceUp, setGraceUp] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setGraceUp(true), BACKEND_GRACE_MS);
    return () => window.clearTimeout(t);
  }, []);

  /* only open browser cameras once the backend has claimed the top-down
     device (or the grace period says it is not coming) */
  const ready = chipsRunning || graceUp;

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    let held: MediaStream[] = [];

    const stopHeld = () => {
      held.forEach((s) => s.getTracks().forEach((t) => t.stop()));
      held = [];
    };

    /* the camera API only exists in a secure context: https, or
       http://localhost / http://127.0.0.1. Over a bare http://<lan-ip> origin
       navigator.mediaDevices is undefined, so say so plainly. */
    if (!window.isSecureContext) {
      setFatal(
        `This page is not a secure origin (${window.location.origin}), so the browser blocks camera access. Open the UI at http://localhost:${window.location.port || "5174"} on this laptop, or serve it over https.`,
      );
      return;
    }
    if (!navigator.mediaDevices?.enumerateDevices) {
      setFatal(
        "This browser does not expose cameras. Use Chrome or Edge over http://localhost or https.",
      );
      return;
    }

    async function listCams() {
      const all = await navigator.mediaDevices.enumerateDevices();
      return all.filter((d) => d.kind === "videoinput");
    }

    async function discover() {
      stopHeld();

      /* Device ids/labels are only exposed once this origin has been granted
         camera permission. Enumerate first; only prompt if we still have no
         labels. A failed prompt does NOT abort discovery: if the default
         camera is busy (it is - the backend holds CAM-01) the others are
         still usable. Only a hard permission denial is fatal. */
      let inputs = await listCams();
      if (cancelled) return;
      const needPermission =
        inputs.length === 0 || inputs.every((d) => !d.label.trim());
      if (needPermission) {
        let primer: MediaStream | null = null;
        try {
          primer = await navigator.mediaDevices.getUserMedia({ video: true });
        } catch (e) {
          const err = e as DOMException;
          if (err.name === "NotAllowedError") {
            if (!cancelled) {
              setFatal(
                `Camera permission denied. Click the camera icon in the address bar, allow access, then reload. ([${err.name}] ${err.message})`,
              );
            }
            return;
          }
          /* NotReadableError (busy) etc: permission was likely still granted,
             fall through and enumerate. */
        } finally {
          primer?.getTracks().forEach((t) => t.stop());
        }
        inputs = await listCams();
        if (cancelled) return;
      }

      if (inputs.length === 0) {
        setFatal(
          "No cameras detected. Check Windows camera privacy (Settings > Privacy > Camera) and Device Manager, then reload.",
        );
        return;
      }

      /* probe each device; the one the backend holds (CAM-01) fails with
         NotReadableError and is skipped, so only the free side cameras are
         claimed here */
      const got: SideCam[] = [];
      for (const d of inputs) {
        if (got.length >= SIDE_SLOTS) break;
        try {
          const s = await navigator.mediaDevices.getUserMedia({
            video: {
              deviceId: { exact: d.deviceId },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
          if (cancelled) {
            s.getTracks().forEach((t) => t.stop());
            return;
          }
          held.push(s);
          got.push({ stream: s, label: d.label || "Camera" });
        } catch {
          /* busy (the backend's top-down camera) or unavailable - skip */
        }
      }
      if (!cancelled) {
        setFatal(null);
        setCams(got);
      }
    }

    void discover();

    /* re-probe when a camera is plugged in or removed */
    const onChange = () => void discover();
    navigator.mediaDevices.addEventListener?.("devicechange", onChange);
    return () => {
      cancelled = true;
      navigator.mediaDevices.removeEventListener?.("devicechange", onChange);
      stopHeld();
    };
  }, [ready]);

  const found = cams?.length ?? 0;
  const waitingMsg = !ready
    ? "Waiting for the backend to claim the top-down camera..."
    : "Connecting...";

  return (
    <Panel
      title="Live cameras CHIPS AHOY PACKAGING"
      className={className}
      actions={
        <div className="flex items-center gap-2">
          <img src={lttsLogo} alt="LTTS" className="h-[13px] w-auto opacity-90" />
          <span className="font-mono text-[11px] text-ink2">
            {found}/{SIDE_SLOTS} side cams
          </span>
        </div>
      }
    >
      {fatal ? (
        <EmptyState title="No camera signal" hint={fatal} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <StreamTile />
            {Array.from({ length: SIDE_SLOTS }, (_, i) =>
              cams?.[i] ? (
                <SideTile key={cams[i].label + i} slot={i} cam={cams[i]} />
              ) : (
                <PlaceholderTile
                  key={`ph-${i}`}
                  slot={i}
                  message={
                    cams === null
                      ? waitingMsg
                      : "No free camera for this slot. Check the USB connection."
                  }
                />
              ),
            )}
          </div>
          {cams !== null && found < SIDE_SLOTS && (
            <p className="mt-3 text-[12px] text-warn">
              Only {found} of {SIDE_SLOTS} side cameras detected. The top-down
              camera is streamed by the backend; the side tiles need two more
              free cameras.
            </p>
          )}
        </>
      )}
    </Panel>
  );
}
