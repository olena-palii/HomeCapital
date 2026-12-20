import type { InstitutionDto } from '@services';
import { Tooltip } from '../../components/base';
import { kindIcons, kindNames } from './institutions';

export function KindIcon({ kind }: { kind: InstitutionDto['kind'] }) {
  const Icon = kindIcons[kind];
  return (
    <Tooltip content={kindNames[kind]}>
      <Icon role="img" aria-label={kindNames[kind]} className="size-4 shrink-0 text-text-muted" />
    </Tooltip>
  );
}
