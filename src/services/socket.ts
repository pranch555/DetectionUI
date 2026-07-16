import type { SimEventMap } from "../mock/simulator";
import { getSimulator } from "../mock/simulator";

/* The single live-stream boundary. Views and the store subscribe through
   this interface only, so swapping the mock for the FastAPI websocket is a
   change in this file alone.

   Real backend contract: one websocket at `${VITE_WS_URL}` sending
   `{ "type": <SocketEventName>, "payload": <matching payload> }` frames. */

export type SocketEventMap = SimEventMap;
export type SocketEventName = keyof SocketEventMap;

export interface InspectionSocket {
  connect(): void;
  disconnect(): void;
  on<K extends SocketEventName>(
    ev: K,
    cb: (payload: SocketEventMap[K]) => void,
  ): () => void;
}

const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? "1") !== "0";
const WS_URL: string =
  import.meta.env.VITE_WS_URL ?? "ws://192.168.1.60:8000/ws";

class MockSocketClient implements InspectionSocket {
  connect() {
    getSimulator().start();
  }
  disconnect() {
    getSimulator().stop();
  }
  on<K extends SocketEventName>(
    ev: K,
    cb: (payload: SocketEventMap[K]) => void,
  ) {
    return getSimulator().on(ev, cb);
  }
}

class RealSocketClient implements InspectionSocket {
  private ws: WebSocket | null = null;
  private listeners = new Map<string, Set<(p: unknown) => void>>();
  private retry = 0;

  connect() {
    this.ws = new WebSocket(WS_URL);
    this.ws.onmessage = (msg) => {
      try {
        const frame = JSON.parse(msg.data as string) as {
          type: string;
          payload: unknown;
        };
        this.listeners.get(frame.type)?.forEach((cb) => cb(frame.payload));
      } catch {
        /* malformed frame, ignore */
      }
    };
    this.ws.onclose = () => {
      const backoff = Math.min(15000, 1000 * 2 ** this.retry++);
      setTimeout(() => this.connect(), backoff);
    };
    this.ws.onopen = () => {
      this.retry = 0;
    };
  }

  disconnect() {
    this.ws?.close();
    this.ws = null;
  }

  on<K extends SocketEventName>(
    ev: K,
    cb: (payload: SocketEventMap[K]) => void,
  ) {
    const set = this.listeners.get(ev) ?? new Set();
    set.add(cb as (p: unknown) => void);
    this.listeners.set(ev, set);
    return () => set.delete(cb as (p: unknown) => void);
  }
}

let socket: InspectionSocket | null = null;
export function getSocket(): InspectionSocket {
  if (!socket) socket = USE_MOCK ? new MockSocketClient() : new RealSocketClient();
  return socket;
}
