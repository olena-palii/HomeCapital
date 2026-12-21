import { Button, Switch, TextButton } from '../base';
import { installLabel } from './install-label';
import { SettingsGroup, SettingsRow } from './SettingsGroup';

export type UpdatesStatus = 'not-packaged' | 'idle' | 'checking' | 'latest' | 'downloading' | 'ready' | 'failed';

export type UpdatesState = {
  version: string;
  automatic: boolean;
  status: UpdatesStatus;
  available: string | null;
  percent: number | null;
  failure: string | null;
  installs: 'restart' | 'installer';
};

export type UpdatesProps = {
  state: UpdatesState | null;
  onCheck: () => void;
  onInstall: () => void;
  onReleaseNotes: () => void;
  onAutomaticChange: (on: boolean) => void;
};

const CANNOT_INSTALL: readonly UpdatesStatus[] = ['not-packaged'];
const CHECK_DISABLED: readonly UpdatesStatus[] = [...CANNOT_INSTALL, 'checking', 'downloading'];

export function UpdatesGroup({ state, onCheck, onInstall, onReleaseNotes, onAutomaticChange }: UpdatesProps) {
  if (!state) return null;
  const label = `Version ${state.version}`;
  return (
    <SettingsGroup id="settings-updates" title="Updates">
      <div role="group" aria-label={label} className="flex min-h-13 items-center justify-between gap-4 px-4 py-2">
        <div className="flex min-w-0 flex-col">
          <span aria-hidden className="font-body text-text">
            {label}
          </span>
          <span
            role="status"
            className={state.status === 'failed' ? 'font-body text-danger-text' : 'font-body text-text-muted'}
          >
            <StatusLine state={state} onReleaseNotes={onReleaseNotes} />
          </span>
        </div>
        {state.status === 'ready' ? (
          <Button variant="primary" className="shrink-0" onClick={onInstall}>
            {installLabel(state)}
          </Button>
        ) : (
          <Button
            variant="secondary"
            className="shrink-0"
            disabled={CHECK_DISABLED.includes(state.status)}
            onClick={onCheck}
          >
            Check for updates
          </Button>
        )}
      </div>
      <SettingsRow label="Check for updates automatically">
        <Switch
          aria-label="Check for updates automatically"
          checked={state.automatic}
          disabled={CANNOT_INSTALL.includes(state.status)}
          onChange={onAutomaticChange}
        />
      </SettingsRow>
    </SettingsGroup>
  );
}

function StatusLine({ state, onReleaseNotes }: { state: UpdatesState; onReleaseNotes: () => void }) {
  switch (state.status) {
    case 'not-packaged':
      return 'Only in the installed app.';
    case 'checking':
      return 'Checking...';
    case 'latest':
      return 'You have the latest version.';
    case 'downloading':
      return `Downloading ${state.available ?? ''}... ${state.percent ?? 0}%`;
    case 'ready':
      return (
        <>
          {`Version ${state.available ?? ''} is ready. `}
          <TextButton onClick={onReleaseNotes}>What&apos;s new</TextButton>
        </>
      );
    case 'failed':
      return `Could not check for updates: ${state.failure ?? ''}`;
    case 'idle':
      return null;
  }
}
