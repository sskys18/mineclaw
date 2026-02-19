import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { GatewayClient } from '../gateway-client.js';

export class WsController implements ReactiveController {
  host: ReactiveControllerHost;
  client: GatewayClient;
  connected = false;

  private cleanup: Array<() => void> = [];

  constructor(host: ReactiveControllerHost, url: string, token?: string) {
    this.host = host;
    host.addController(this);
    this.client = new GatewayClient(url, token);
  }

  hostConnected() {
    this.cleanup.push(
      this.client.on('_connected', () => {
        this.connected = true;
        this.host.requestUpdate();
      }),
      this.client.on('_disconnected', () => {
        this.connected = false;
        this.host.requestUpdate();
      }),
    );
    this.client.connect();
  }

  hostDisconnected() {
    this.cleanup.forEach((fn) => fn());
    this.cleanup = [];
    this.client.disconnect();
  }
}
