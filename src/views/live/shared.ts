import { useEffect, useState } from "react";
import type { Detection, InspectionEvent, LineId } from "../../types";

/* Shared helpers for the live line view only. */

/* every line inspects on the same top-down camera (CAM-01); the backend owns
   the device and runs the selected line's model on its frames */
export const CAMERA_ID: Record<LineId, string> = {
  ritz_crackers: "CAM-01 TOP-DOWN RITZ",
  oreo_cookies: "CAM-01 TOP-DOWN OREO",
  chips_ahoy_packaging: "CAM-01 TOP-DOWN CHIPS PKG",
};

/* Ticking wall clock. Keep it inside small leaf components so the once a
   second re-render never touches the rest of the view. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/* Highest confidence detection, the one the HUD and cards call out. */
export function topDetection(ev: InspectionEvent): Detection | undefined {
  if (ev.detections.length === 0) return undefined;
  return ev.detections.reduce((a, b) => (b.confidence > a.confidence ? b : a));
}
