import { Panel, Segmented } from "../../components/ui";
import { useAppStore } from "../../store/useAppStore";
import type { FeedSource } from "../../store/useAppStore";

/* Picks what the live view renders: the synthetic demo scene, a webcam
   attached to this machine, or the MJPEG stream from the edge device.
   Against the real backend the webcam option is hidden: the backend owns
   the shared top-down camera, and opening it in the browser too would
   steal the device and blank the inference stream. */

const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? "1") !== "0";
const SOURCES: FeedSource[] = USE_MOCK
  ? ["mock", "webcam", "stream"]
  : ["mock", "stream"];

const SOURCE_LABELS: Record<FeedSource, string> = {
  mock: "Synthetic",
  webcam: "Webcam",
  stream: "Edge stream",
};

export default function FeedSourceCard() {
  const feed = useAppStore((s) => s.feed);
  const setFeedSource = useAppStore((s) => s.setFeedSource);
  const setStreamUrl = useAppStore((s) => s.setStreamUrl);

  return (
    <Panel title="Live feed source">
      <div className="flex flex-col gap-3">
        <Segmented
          options={SOURCES}
          value={feed.source}
          onChange={setFeedSource}
          renderOption={(s) => SOURCE_LABELS[s]}
        />
        {feed.source === "stream" && (
          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">MJPEG stream url</span>
            <input
              type="url"
              value={feed.streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
              spellCheck={false}
              placeholder="http://192.168.1.60:8000/stream.mjpg"
              className="h-9 rounded-sm border border-hairline2 bg-raised px-3 font-mono text-[12px] text-ink placeholder:text-faint"
            />
          </label>
        )}
        {feed.source === "webcam" && (
          <p className="text-[12px] text-mute">
            Uses the default camera attached to this machine. The browser will
            ask for camera permission the first time the live view opens.
          </p>
        )}
        <p className="text-[12px] text-mute">
          The feed is the picture only. Verdicts, scores and overlays always
          come from the inference stream: the built in simulator today, the
          live model over the websocket once VITE_USE_MOCK=0 points at the
          FastAPI backend.
        </p>
      </div>
    </Panel>
  );
}
