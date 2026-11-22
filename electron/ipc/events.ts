import type { Services } from '@services';
import { DATA_CHANGED, SYNC_CHANGED } from './contract';

/**
 * Tells the renderer about changes it did not ask for: rates written in the background change converted amounts, and
 * rate downloads start and end. Rates written while a download runs send one data-changed, after the download ends,
 * so a page shows its refresh notice once with the final amounts.
 * Subscribe after `createServices`, so converted amounts are recomputed before the event is sent.
 * @param services - the app's services.
 * @param send - posts an event to the renderer.
 */
export function forwardEvents(services: Services, send: (channel: string) => void): void {
  let held = false;
  services.rates.onRatesChanged(() => {
    if (services.rates.isSyncing()) held = true;
    else send(DATA_CHANGED);
  });
  services.rates.onSyncChanged(() => {
    send(SYNC_CHANGED);
    if (held && !services.rates.isSyncing()) {
      held = false;
      send(DATA_CHANGED);
    }
  });
}
