import Bonjour from 'bonjour-service';
import { getConfig } from '../config/loader.js';
import { createSubLogger } from '../infra/logger.js';
import { version } from '../version.js';

const log = createSubLogger('discovery');

let bonjourInstance: InstanceType<typeof Bonjour> | null = null;

export function startDiscovery(): void {
  const cfg = getConfig();
  const port = cfg.gateway.port;

  try {
    bonjourInstance = new Bonjour();

    bonjourInstance.publish({
      name: 'Mineclaw Gateway',
      type: 'mineclaw',
      port,
      txt: {
        version,
        protocol: '1',
      },
    });

    log.info({ port }, 'mDNS service published');
  } catch (err) {
    log.warn({ err }, 'Failed to start mDNS discovery');
  }
}

export function stopDiscovery(): void {
  if (bonjourInstance) {
    bonjourInstance.unpublishAll(() => {
      bonjourInstance?.destroy();
      bonjourInstance = null;
    });
  }
}

export function browseForGateways(): Promise<Array<{ name: string; host: string; port: number }>> {
  return new Promise((resolve) => {
    const bonjour = new Bonjour();
    const results: Array<{ name: string; host: string; port: number }> = [];

    const browser = bonjour.find({ type: 'mineclaw' }, (service) => {
      results.push({
        name: service.name,
        host: service.host,
        port: service.port,
      });
    });

    // Wait 3 seconds then return results
    setTimeout(() => {
      browser.stop();
      bonjour.destroy();
      resolve(results);
    }, 3000);
  });
}
