import type { Services } from '@services';
import { BANK_SYNC_CHANGED, DATA_CHANGED, PRICE_SYNC_CHANGED, PRICES_CHANGED, SYNC_CHANGED } from './contract';

type Send = (channel: string) => void;

function forwardRateEvents(rates: Services['rates'], send: Send): void {
  let ratesChangedDuringSync = false;
  rates.onRatesChanged(() => {
    if (rates.isSyncing()) ratesChangedDuringSync = true;
    else send(DATA_CHANGED);
  });
  rates.onSyncChanged(() => {
    send(SYNC_CHANGED);
    if (ratesChangedDuringSync && !rates.isSyncing()) {
      ratesChangedDuringSync = false;
      send(DATA_CHANGED);
    }
  });
}

function forwardPriceEvents(stockPrices: Services['stockPrices'], send: Send): void {
  let pricesStoredDuringSync = false;
  stockPrices.onPricesChanged(() => {
    if (stockPrices.isSyncing()) pricesStoredDuringSync = true;
  });
  stockPrices.onSyncChanged(() => {
    send(PRICE_SYNC_CHANGED);
    if (pricesStoredDuringSync && !stockPrices.isSyncing()) {
      pricesStoredDuringSync = false;
      send(PRICES_CHANGED);
    }
  });
}

function forwardBankEvents(bankConnections: Services['bankConnections'], send: Send): void {
  bankConnections.onChanged(() => send(BANK_SYNC_CHANGED));
  bankConnections.onWritten(() => send(DATA_CHANGED));
}

export function forwardEvents(services: Services, send: Send): void {
  forwardRateEvents(services.rates, send);
  forwardPriceEvents(services.stockPrices, send);
  forwardBankEvents(services.bankConnections, send);
}
