import type { ColumnKind } from './types';

type KindStyle = {
  cell: string;
  header: string;
  content?: string;
  minWidth?: string;
};

export const kindStyles: Record<ColumnKind, KindStyle> = {
  date: { cell: 'font-numeric', header: 'text-left', minWidth: 'min-w-[10ch]' },
  amount: { cell: 'font-numeric text-right', header: 'text-right', content: 'justify-end', minWidth: 'min-w-[10ch]' },
  rate: { cell: 'font-numeric text-right', header: 'text-right', content: 'justify-end', minWidth: 'min-w-[14ch]' },
  text: { cell: 'font-body', header: 'text-left' },
  longText: { cell: 'font-body', header: 'text-left', minWidth: 'min-w-52' },
  badge: { cell: 'font-body', header: 'text-left', minWidth: 'min-w-40' },
  flag: { cell: 'text-center', header: 'text-center', content: 'justify-center' },
  color: { cell: 'font-body', header: 'text-left' },
  buttons: { cell: 'font-body', header: 'text-left', minWidth: 'min-w-14' },
  status: { cell: 'font-body', header: 'text-left', minWidth: 'min-w-20' },
};
