import type { Services } from '@services';
import { DATA_CHANGED, SYNC_CHANGED } from './contract';

/**
 * Tells the renderer about changes it did not ask for: rates written in the background change converted amounts, and
 * rate downloads start and end.
 * Subscribe after `createServices`, so converted amounts are recomputed before the event is sent.
 * @param services - the app's services.
 * @param send - posts an event to the renderer.
 */
export function forwardEvents(services: Services, send: (channel: string) => void): void {
  services.rates.onRatesChanged(() => send(DATA_CHANGED));
  services.rates.onSyncChanged(() => send(SYNC_CHANGED));
}
