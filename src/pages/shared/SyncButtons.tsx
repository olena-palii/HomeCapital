import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button, useLoadingIndicator } from '../../components/base';

/**
 * Sync rates of user-interface.md 5.3 and 5.4: starts a sync of every currency, and turns while one runs.
 * @param running - a sync runs, started here or in the background.
 */
export function SyncRatesButton({ running }: { running: boolean }) {
  // From the click until `syncAll` settles, so the button changes before the first sync event.
  const [starting, setStarting] = useState(false);
  // Turns at least 400 ms, so a short sync is still seen (user-interface.md 2, Loading indicator).
  const syncing = useLoadingIndicator(starting || running, { showAfter: 0 });
  const syncRates = async () => {
    setStarting(true);
    // What failed is not shown: the statuses in the header and the table show what is still missing, and the main
    // process logs a call that failed.
    try {
      await window.api.rates.syncAll();
    } catch {
      // Nothing to show.
    }
    setStarting(false);
  };
  return (
    <Button
      variant="success"
      icon={RefreshCw}
      // As wide as "Sync rates", the longer text, so the button keeps its width while it syncs.
      className="min-w-30"
      spinning={syncing}
      disabled={syncing}
      onClick={() => void syncRates()}
    >
      {syncing ? 'Syncing...' : 'Sync rates'}
    </Button>
  );
}

/**
 * Sync prices of user-interface.md 5.13 and 5.15: starts a sync of the prices of every stock with investments, and turns while
 * one runs, started here or in the background.
 */
export function SyncPricesButton() {
  const [running, setRunning] = useState(false);
  // From the click until `sync` settles, so the button changes before the first sync event.
  const [starting, setStarting] = useState(false);
  useEffect(() => {
    let current = true;
    const load = async () => {
      try {
        const status = await window.api.stockPrices.syncStatus();
        if (current) setRunning(status.syncing);
      } catch {
        // The button stays as it is; the next event asks again.
      }
    };
    void load();
    const unsubscribe = window.api.onPriceSyncChanged(() => void load());
    return () => {
      current = false;
      unsubscribe();
    };
  }, []);
  // Turns at least 400 ms, so a short sync is still seen (user-interface.md 2, Loading indicator).
  const syncing = useLoadingIndicator(starting || running, { showAfter: 0 });
  const syncPrices = async () => {
    setStarting(true);
    // What failed is not shown: the statuses in the table show what is still missing, and the main process logs it.
    try {
      await window.api.stockPrices.sync();
    } catch {
      // Nothing to show.
    }
    setStarting(false);
  };
  return (
    <Button
      variant="success"
      icon={RefreshCw}
      // As wide as "Sync prices", the longer text, so the button keeps its width while it syncs.
      className="min-w-32"
      spinning={syncing}
      disabled={syncing}
      onClick={() => void syncPrices()}
    >
      {syncing ? 'Syncing...' : 'Sync prices'}
    </Button>
  );
}
