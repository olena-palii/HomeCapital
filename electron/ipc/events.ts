import type { Services } from '@services';
import { DATA_CHANGED, PRICE_SYNC_CHANGED, PRICES_CHANGED, SYNC_CHANGED } from './contract';

/**
 * Tells the renderer about changes it did not ask for: rates written in the background change converted amounts, and
 * rate downloads start and end. Rates written while a download runs send one data-changed, after the download ends,
 * so a page shows its refresh notice once with the final amounts. Price downloads start and end too, and the prices
 * a download stored send one prices-changed, after it ends; a price the user writes sends none.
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
  let stored = false;
  services.stockPrices.onPricesChanged(() => {
    if (services.stockPrices.isSyncing()) stored = true;
  });
  services.stockPrices.onSyncChanged(() => {
    send(PRICE_SYNC_CHANGED);
    if (stored && !services.stockPrices.isSyncing()) {
      stored = false;
      send(PRICES_CHANGED);
    }
  });
}
