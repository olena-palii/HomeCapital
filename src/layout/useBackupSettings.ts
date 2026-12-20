import { useEffect, useState } from 'react';
import type { BackupScheduleState } from '@ipc';
import type { Result } from '@services';
import type { BackupsProps } from '../components/settings';

export function useBackupSettings(): BackupsProps {
  const [state, setState] = useState<BackupScheduleState | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    window.api.backups.state().then(setState, (e: unknown) => setRefusal(messageOf(e)));
    window.api.demo.state().then(
      ({ open }) => setPaused(open),
      () => setPaused(false),
    );
  }, []);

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
    onRunNow: () => answer(window.api.backups.runNow()).then((made) => made?.last_attempt ?? null),
  };
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
