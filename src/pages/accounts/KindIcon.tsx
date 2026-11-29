import type { InstitutionDto } from '@services';
import { Tooltip } from '../../components/base';
import { kindIcons, kindNames } from './institutions';

/** The icon of a kind of institution, with the kind as its name and tooltip (user-interface.md 1.6). */
export function KindIcon({ kind }: { kind: InstitutionDto['kind'] }) {
  const Icon = kindIcons[kind];
  return (
    <Tooltip content={kindNames[kind]}>
      <Icon role="img" aria-label={kindNames[kind]} className="size-4 shrink-0 text-text-muted" />
    </Tooltip>
  );
}
