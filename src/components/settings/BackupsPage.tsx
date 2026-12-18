import { useEffect, useRef, useState } from 'react';
import { Button, CutText, MessageBox, Select, Switch, TextInput } from '../base';
import { Check, X } from 'lucide-react';
import { formatDateTimeSeconds, formatTime } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { SettingsGroup, SettingsRow } from './SettingsGroup';

export type BackupFrequency = 'daily' | 'weekly';

/** The settings of the scheduled backups with the last backup and the last attempt, as the backend keeps them. */
export type BackupsState = {
  enabled: boolean;
  folder: string | null;
  frequency: BackupFrequency;
  keep: number;
  /** ISO time of the last backup that succeeded. */
  last_backup: string | null;
  last_attempt: { at: string; ok: boolean; message: string | null } | null;
};

/** One backup tried: its time, whether it succeeded, and why it failed. */
export type BackupAttempt = NonNullable<BackupsState['last_attempt']>;

export type BackupsProps = {
  /** `null` until it is loaded. */
  state: BackupsState | null;
  /** Why the last change or Back up now was refused, or `null`. */
  refusal: string | null;
  onChange: (patch: Partial<Pick<BackupsState, 'enabled' | 'frequency' | 'keep'>>) => void;
  /** Opens the system folder dialog. */
  onChooseFolder: () => void;
  /** Makes a backup at once; settles with its attempt, or `null` when it was refused. */
  onRunNow: () => Promise<BackupAttempt | null>;
  /** The backups are paused, as they are while the demo is open: no backup is made. */
  paused?: boolean;
};

/** Back up now shows Backing up... this long after a click at least, so a quick answer still shows that it ran. */
const RUN_NOW_MIN_MS = 1000;

const frequencies: { value: BackupFrequency; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
];

/** A time of the backend as the page shows it. */
const shownTime = (iso: string) => formatDateTimeSeconds(Date.parse(iso) / 1000);

/**
 * The page Backups of the settings ([user-interface.md 3.5](../../../docs/design/user-interface.md#35-settings)): the
 * schedule of the backups into a folder, and how the last ones went.
 */
export function BackupsPage({ state, refusal, onChange, onChooseFolder, onRunNow, paused = false }: BackupsProps) {
  if (!state) return null;
  return (
    <>
      {paused && <MessageBox kind="warning">Paused while the demo is open</MessageBox>}
      <SettingsGroup id="settings-schedule" title="Schedule">
        <SettingsRow label="Back up on a schedule">
          <Switch
            aria-label="Back up on a schedule"
            checked={state.enabled}
            onChange={(enabled) => onChange({ enabled })}
          />
        </SettingsRow>
        <SettingsRow label="Folder">
          <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
            <CutText className={state.folder ? 'font-body text-text' : 'font-body text-text-muted'}>
              {state.folder ?? 'No folder'}
            </CutText>
            <Button variant="secondary" className="shrink-0" onClick={onChooseFolder}>
              Choose...
            </Button>
          </div>
        </SettingsRow>
        <SettingsRow label="Frequency">
          <Select
            aria-label="Frequency"
            value={state.frequency}
            onChange={(frequency) => onChange({ frequency })}
            options={frequencies}
            className="shrink-0"
          />
        </SettingsRow>
        <SettingsRow label="Keep">
          {/* Remounted with each kept value, so a refused one goes back to it at the next answer. */}
          <KeepField key={state.keep} keep={state.keep} onChange={(keep) => onChange({ keep })} />
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup id="settings-last-backups" title="Status">
        <SettingsRow label="Last backup">
          <span className="font-body whitespace-nowrap text-text">
            {state.last_backup ? shownTime(state.last_backup) : 'None'}
          </span>
        </SettingsRow>
        <SettingsRow label="Last attempt">
          <LastAttempt attempt={state.last_attempt} />
        </SettingsRow>
      </SettingsGroup>
      {refusal && <MessageBox kind="error">{refusal}</MessageBox>}
      <RunNow onRunNow={onRunNow} disabled={paused} />
    </>
  );
}

/**
 * Back up now with its result to its right. A click clears the result; the button shows Backing up..., disabled,
 * until the answer comes back and for one second after the click at least; then the result shows.
 */
function RunNow({ onRunNow, disabled }: { onRunNow: () => Promise<BackupAttempt | null>; disabled: boolean }) {
  const [running, setRunning] = useState(false);
  // The attempt of the last click: shown until the next click, or until Settings close.
  const [attempt, setAttempt] = useState<BackupAttempt | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const run = () => {
    setAttempt(null);
    setRunning(true);
    const atLeast = new Promise((resolve) => setTimeout(resolve, RUN_NOW_MIN_MS));
    // A refused or rejected call shows nothing here: its reason is the error above the button.
    const answered = onRunNow().catch(() => null);
    void Promise.all([answered, atLeast]).then(([made]) => {
      if (!mounted.current) return;
      setRunning(false);
      setAttempt(made);
    });
  };
  return (
    <div className="flex items-center gap-3">
      <Button variant="secondary" disabled={running || disabled} onClick={run} className="shrink-0">
        {running ? 'Backing up...' : 'Back up now'}
      </Button>
      <span role="status" aria-label="Result of Back up now" className="flex min-w-0 items-center gap-1.5">
        {attempt && <AttemptResult attempt={attempt} />}
      </span>
    </div>
  );
}

/** What Back up now did: the time of the backup it created, or why it failed. */
function AttemptResult({ attempt }: { attempt: BackupAttempt }) {
  const Icon = attempt.ok ? Check : X;
  const color = attempt.ok ? 'text-success-text' : 'text-danger-text';
  return (
    <>
      <Icon className={classes('size-4 shrink-0', color)} aria-hidden />
      <CutText className={classes('font-body', color)}>
        {attempt.ok
          ? `Backup created at ${formatTime(Date.parse(attempt.at) / 1000)}`
          : `Failed: ${attempt.message ?? ''}`}
      </CutText>
    </>
  );
}

/** How many scheduled backups stay: each number typed is sent, and the backend refuses one outside 1 to 100. */
function KeepField({ keep, onChange }: { keep: number; onChange: (keep: number) => void }) {
  const [typed, setTyped] = useState(String(keep));
  return (
    <div className="w-20 shrink-0 [&_input]:w-full">
      <TextInput
        aria-label="Keep"
        value={typed}
        onChange={(value) => {
          setTyped(value);
          if (value.trim() !== '') onChange(Number(value));
        }}
      />
    </div>
  );
}

/** The time of the last attempt, and its reason when it failed. */
function LastAttempt({ attempt }: { attempt: BackupsState['last_attempt'] }) {
  if (!attempt) return <span className="font-body text-text">None</span>;
  return (
    <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
      <span className="font-body shrink-0 whitespace-nowrap text-text">{shownTime(attempt.at)}</span>
      {!attempt.ok && <CutText className="font-body text-danger-text">{`Failed: ${attempt.message ?? ''}`}</CutText>}
    </span>
  );
}
