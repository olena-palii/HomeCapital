import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button, useLoadingIndicator } from '../../components/base';

const SPIN_AT_ONCE = { showAfter: 0 };

const failureShownByStatusesAndLoggedByMainProcess = () => undefined;
const statusAskedAgainOnNextEvent = () => undefined;

const WIDTH_OF_SYNC_RATES_TEXT = 'min-w-30';
const WIDTH_OF_SYNC_PRICES_TEXT = 'min-w-32';

export function SyncRatesButton({ running }: { running: boolean }) {
  const [startedBeforeFirstSyncEvent, setStartedBeforeFirstSyncEvent] = useState(false);
  const syncing = useLoadingIndicator(startedBeforeFirstSyncEvent || running, SPIN_AT_ONCE);
  const syncRates = async () => {
    setStartedBeforeFirstSyncEvent(true);
    try {
      await window.api.rates.syncAll();
    } catch {
      failureShownByStatusesAndLoggedByMainProcess();
    }
    setStartedBeforeFirstSyncEvent(false);
  };
  return (
    <Button
      variant="success"
      icon={RefreshCw}
      className={WIDTH_OF_SYNC_RATES_TEXT}
      spinning={syncing}
      disabled={syncing}
      onClick={() => void syncRates()}
    >
      {syncing ? 'Syncing...' : 'Sync rates'}
    </Button>
  );
}

export function SyncPricesButton() {
  const [running, setRunning] = useState(false);
  const [startedBeforeFirstSyncEvent, setStartedBeforeFirstSyncEvent] = useState(false);
  useEffect(() => {
    let current = true;
    const load = async () => {
      try {
        const status = await window.api.stockPrices.syncStatus();
        if (current) setRunning(status.syncing);
      } catch {
        statusAskedAgainOnNextEvent();
      }
    };
    void load();
    const unsubscribe = window.api.onPriceSyncChanged(() => void load());
    return () => {
      current = false;
      unsubscribe();
    };
  }, []);
  const syncing = useLoadingIndicator(startedBeforeFirstSyncEvent || running, SPIN_AT_ONCE);
  const syncPrices = async () => {
    setStartedBeforeFirstSyncEvent(true);
    try {
      await window.api.stockPrices.sync();
    } catch {
      failureShownByStatusesAndLoggedByMainProcess();
    }
    setStartedBeforeFirstSyncEvent(false);
  };
  return (
    <Button
      variant="success"
      icon={RefreshCw}
      className={WIDTH_OF_SYNC_PRICES_TEXT}
      spinning={syncing}
      disabled={syncing}
      onClick={() => void syncPrices()}
    >
      {syncing ? 'Syncing...' : 'Sync prices'}
    </Button>
  );
}
