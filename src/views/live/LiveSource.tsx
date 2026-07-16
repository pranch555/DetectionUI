import { useEffect, useRef, useState } from "react";
import type { InspectionEvent } from "../../types";
import { DEFECT_COLORS, DEFECT_LABELS } from "../../types";
import { fmtConfidence } from "../../lib/format";

/* Real feed layers for the live camera frame. The webcam layer renders a
   camera attached to this machine via getUserMedia; the stream layer renders
   an MJPEG url served by the edge device. Inference overlays draw on top of
   either, using the normalized bboxes from the event stream. */

function SourceError({ message }: { message: string }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-bg px-8 text-center">
      <div>
        <div className="font-display text-[13px] font-bold uppercase tracking-[0.12em] text-warn">
          No signal
        </div>
        <p className="mt-1.5 max-w-sm text-[12px] text-mute">{message}</p>
      </div>
    </div>
  );
}

export function WebcamLayer() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser does not expose cameras. Use Chrome or Edge over http://localhost or https.");
      return;
    }
    navigator.mediaDevices
      .getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play().catch(() => {});
        }
      })
      .catch((e: DOMException) => {
        setError(
          e.name === "NotAllowedError"
            ? "Camera permission denied. Allow camera access for this site, then reopen this view."
            : "No camera found. Check that the camera is connected, then reopen this view.",
        );
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <>
      <video
        ref={videoRef}
        muted
        playsInline
        className="absolute inset-0 h-full w-full object-cover"
      />
      {error && <SourceError message={error} />}
    </>
  );
}

export function StreamLayer({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return (
    <>
      {!failed && (
        <img
          src={url}
          alt="Live inspection stream"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      {failed && (
        <SourceError
          message={`Stream unreachable at ${url}. Check the edge device and the url in Settings.`}
        />
      )}
    </>
  );
}

/* Boxes and heatmap blobs positioned by bbox fractions, so they track any
   feed rendered underneath. Expects the stream to match the inference
   frame's aspect (4:3 on the line cameras). */
export function LiveOverlays({
  event,
  heatmap,
  boxes,
}: {
  event: InspectionEvent;
  heatmap: boolean;
  boxes: boolean;
}) {
  if (event.verdict !== "reject") return null;
  return (
    <div className="pointer-events-none absolute inset-0">
      {heatmap &&
        event.detections.map((d, i) => {
          const [x, y, w, h] = d.bbox;
          return (
            <div
              key={`hm${i}`}
              className="absolute"
              style={{
                left: `${(x + w / 2) * 100}%`,
                top: `${(y + h / 2) * 100}%`,
                width: `${Math.max(18, w * 160)}%`,
                height: `${Math.max(18, h * 160)}%`,
                transform: "translate(-50%, -50%)",
                background:
                  "radial-gradient(closest-side, rgba(255,45,26,0.55), rgba(255,157,31,0.26), transparent)",
                filter: "blur(10px)",
                mixBlendMode: "screen",
              }}
            />
          );
        })}
      {boxes &&
        event.detections.map((d, i) => {
          const [x, y, w, h] = d.bbox;
          return (
            <div
              key={`bb${i}`}
              className="absolute"
              style={{
                left: `${x * 100}%`,
                top: `${y * 100}%`,
                width: `${w * 100}%`,
                height: `${h * 100}%`,
                border: `1.5px solid ${DEFECT_COLORS[d.class]}`,
              }}
            >
              <span
                className="absolute -top-[16px] left-0 whitespace-nowrap px-1 font-mono text-[9px] font-semibold uppercase leading-[15px]"
                style={{ background: DEFECT_COLORS[d.class], color: "#081120" }}
              >
                {DEFECT_LABELS[d.class]} {fmtConfidence(d.confidence)}
              </span>
            </div>
          );
        })}
    </div>
  );
}
