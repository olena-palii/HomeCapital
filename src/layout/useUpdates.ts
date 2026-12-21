import { useEffect, useState } from 'react';
import type { UpdateState } from '@ipc';
import type { UpdatesProps } from '../components/settings';

export function useUpdates(): UpdatesProps {
  const [state, setState] = useState<UpdateState | null>(null);

  useEffect(() => {
    let changedBeforeTheFirstAnswer = false;
    const unsubscribe = window.api.onUpdateChanged((changed) => {
      changedBeforeTheFirstAnswer = true;
      setState(changed);
    });
    window.api.updates.state().then(
      (first) => {
        if (!changedBeforeTheFirstAnswer) setState(first);
      },
      () => setState(null),
    );
    return unsubscribe;
  }, []);

  return {
    state,
    onCheck: () => void window.api.updates.check().then(setState),
    onInstall: () => void window.api.updates.install(),
    onReleaseNotes: () => void window.api.updates.openReleaseNotes(),
    onAutomaticChange: (on) => void window.api.updates.setAutomatic(on).then(setState),
  };
}
