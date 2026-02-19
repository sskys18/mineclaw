import type { RequestFrame, ResponseFrame, EventFrame, GatewayFrame } from './types.js';

type EventHandler = (payload: unknown) => void;

export class GatewayClient {
  private ws: WebSocket | null = null;
  private requestId = 0;
  private pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private eventHandlers = new Map<string, Set<EventHandler>>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private _connected = false;

  constructor(
    private url: string,
    private token?: string,
  ) {}

  get connected(): boolean {
    return this._connected;
  }

  connect(): void {
    const wsUrl = this.token ? `${this.url}?token=${this.token}` : this.url;
    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      this._connected = true;
      this.emit('_connected', null);
    };

    this.ws.onmessage = (event) => {
      try {
        const frame: GatewayFrame = JSON.parse(event.data);
        this.handleFrame(frame);
      } catch {
        console.error('Failed to parse gateway frame');
      }
    };

    this.ws.onclose = () => {
      this._connected = false;
      this.emit('_disconnected', null);
      this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      this._connected = false;
    };
  }

  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this._connected = false;
  }

  async call<T = unknown>(method: string, params?: unknown): Promise<T> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('Not connected');
    }

    const id = String(++this.requestId);
    const frame: RequestFrame = { type: 'req', id, method, params };

    return new Promise((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
      });
      this.ws!.send(JSON.stringify(frame));

      // Timeout after 30s
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`RPC timeout: ${method}`));
        }
      }, 30000);
    });
  }

  on(event: string, handler: EventHandler): () => void {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, new Set());
    }
    this.eventHandlers.get(event)!.add(handler);
    return () => this.eventHandlers.get(event)?.delete(handler);
  }

  private handleFrame(frame: GatewayFrame): void {
    if (frame.type === 'res') {
      const res = frame as ResponseFrame;
      const pending = this.pending.get(res.id);
      if (pending) {
        this.pending.delete(res.id);
        if (res.ok) {
          pending.resolve(res.payload);
        } else {
          pending.reject(new Error(res.error?.message || 'RPC error'));
        }
      }
    } else if (frame.type === 'event') {
      const evt = frame as EventFrame;
      this.emit(evt.event, evt.payload);
    }
    // hello-ok is handled implicitly by connection state
    if ((frame as Record<string, unknown>).type === 'hello-ok') {
      this.emit('_hello', frame);
    }
  }

  private emit(event: string, payload: unknown): void {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(payload);
        } catch (err) {
          console.error(`Event handler error (${event}):`, err);
        }
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 3000);
  }
}
