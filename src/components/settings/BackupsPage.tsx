import { useEffect, useRef, useState } from 'react';
import { Button, CutText, MessageBox, Select, Switch, TextInput } from '../base';
import { Check, X } from 'lucide-react';
import { formatDateTimeSeconds, formatTime } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { SettingsGroup, SettingsRow } from './SettingsGroup';

export type BackupFrequency = 'daily' | 'weekly';

type IsoDateTime = string;

export type BackupsState = {
  enabled: boolean;
  folder: string | null;
  frequency: BackupFrequency;
  keep: number;
  last_backup: IsoDateTime | null;
  last_attempt: { at: IsoDateTime; ok: boolean; message: string | null } | null;
};

export type BackupAttempt = NonNullable<BackupsState['last_attempt']>;

export type BackupsProps = {
  state: BackupsState | null;
  refusal: string | null;
  onChange: (patch: Partial<Pick<BackupsState, 'enabled' | 'frequency' | 'keep'>>) => void;
  onChooseFolder: () => void;
  onRunNow: () => Promise<BackupAttempt | null>;
  paused?: boolean;
};

const RUN_NOW_MIN_MS = 1000;

const frequencies: { value: BackupFrequency; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
];

const shownTime = (iso: IsoDateTime) => formatDateTimeSeconds(Date.parse(iso) / 1000);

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

function RunNow({ onRunNow, disabled }: { onRunNow: () => Promise<BackupAttempt | null>; disabled: boolean }) {
  const [running, setRunning] = useState(false);
  const [lastClickAttempt, setLastClickAttempt] = useState<BackupAttempt | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const run = () => {
    setLastClickAttempt(null);
    setRunning(true);
    const atLeast = new Promise((resolve) => setTimeout(resolve, RUN_NOW_MIN_MS));
    const attemptOrNoneWhenRefused = onRunNow().catch(() => null);
    void Promise.all([attemptOrNoneWhenRefused, atLeast]).then(([made]) => {
      if (!mounted.current) return;
      setRunning(false);
      setLastClickAttempt(made);
    });
  };
  return (
    <div className="flex items-center gap-3">
      <Button variant="secondary" disabled={running || disabled} onClick={run} className="shrink-0">
        {running ? 'Backing up...' : 'Back up now'}
      </Button>
      <span role="status" aria-label="Result of Back up now" className="flex min-w-0 items-center gap-1.5">
        {lastClickAttempt && <AttemptResult attempt={lastClickAttempt} />}
      </span>
    </div>
  );
}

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

function LastAttempt({ attempt }: { attempt: BackupsState['last_attempt'] }) {
  if (!attempt) return <span className="font-body text-text">None</span>;
  return (
    <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
      <span className="font-body shrink-0 whitespace-nowrap text-text">{shownTime(attempt.at)}</span>
      {!attempt.ok && <CutText className="font-body text-danger-text">{`Failed: ${attempt.message ?? ''}`}</CutText>}
    </span>
  );
}
