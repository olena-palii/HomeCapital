import { CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { StatementCoverage } from '@services';
import type { SearchOption, StatusKind } from '../../components/base';

export const coverageViews: Record<StatementCoverage, { kind: StatusKind; icon: LucideIcon; label: string }> = {
  covered: { kind: 'success', icon: CircleCheck, label: 'Covered' },
  partly: { kind: 'warning', icon: TriangleAlert, label: 'Partly' },
  none: { kind: 'error', icon: CircleAlert, label: 'None' },
};

export const coverageOptions: SearchOption[] = (['covered', 'partly', 'none'] as const).map((value) => ({
  value,
  label: coverageViews[value].label,
}));
