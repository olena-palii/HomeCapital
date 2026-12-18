import { useEffect, useState } from 'react';
import type { BackupScheduleState } from '@ipc';
import type { Result } from '@services';
import type { BackupsProps } from '../components/settings';

/**
 * The page Backups of Settings over `window.api.backups`: loads the state, and whether the demo pauses the backups,
 * when the dialog opens, and shows the answer of each change, or its refusal.
 * @returns the props of the page.
 */
export function useBackupSettings(): BackupsProps {
  const [state, setState] = useState<BackupScheduleState | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    window.api.backups.state().then(setState, (e: unknown) => setRefusal(messageOf(e)));
    // The backups are paused while the demo is open.
    window.api.demo.state().then(
      ({ open }) => setPaused(open),
      () => setPaused(false),
    );
  }, []);

  /** Shows the new state, or why the call was refused; a refused call leaves the state shown. */
  const answer = (call: Promise<Result<BackupScheduleState>>): Promise<BackupScheduleState | null> =>
    call.then(
      (result) => {
        if (!result.ok) {
          setRefusal(result.issues.map((issue) => issue.message).join('; '));
          return null;
        }
        setState(result.data);
        setRefusal(null);
        return result.data;
      },
      (e: unknown) => {
        setRefusal(messageOf(e));
        return null;
      },
    );

  return {
    state,
    refusal,
    paused,
    onChange: (patch) => void answer(window.api.backups.update(patch)),
    onChooseFolder: () => void answer(window.api.backups.chooseFolder()),
    // The attempt of this click, shown next to the button; a refusal shows above it instead.
    onRunNow: () => answer(window.api.backups.runNow()).then((made) => made?.last_attempt ?? null),
  };
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
