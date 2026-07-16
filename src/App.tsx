import { useEffect } from "react";
import { useAppStore } from "./store/useAppStore";
import { Header, NavRail, AlertBar } from "./components/chrome";
import { PulseStrip } from "./components/PulseStrip";
import type { ViewId } from "./types";
import LiveLine from "./views/LiveLine";
import EventLog from "./views/EventLog";
import Analytics from "./views/Analytics";
import SystemHealth from "./views/SystemHealth";
import Settings from "./views/Settings";

const VIEWS: Record<ViewId, () => React.JSX.Element> = {
  live: LiveLine,
  events: EventLog,
  analytics: Analytics,
  health: SystemHealth,
  settings: Settings,
};

const KEY_TO_VIEW: Record<string, ViewId> = {
  "1": "live",
  "2": "events",
  "3": "analytics",
  "4": "health",
  "5": "settings",
};

export default function App() {
  const boot = useAppStore((s) => s.boot);
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);

  useEffect(() => {
    boot();
  }, [boot]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      )
        return;
      const v = KEY_TO_VIEW[e.key];
      if (v) setView(v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setView]);

  const View = VIEWS[view];

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <Header />
      <PulseStrip />
      <AlertBar />
      <div className="flex min-h-0 flex-1">
        <NavRail />
        <main className="min-w-0 flex-1 overflow-y-auto p-4">
          <View />
        </main>
      </div>
    </div>
  );
}
