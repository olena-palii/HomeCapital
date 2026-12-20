import { FileText } from 'lucide-react';
import { countOf } from '../../../format/formatters';
import { ResultPanel } from './ResultPanel';

export type RunningStepProps = {
  fileName: string;
  rowCount: number;
};

export function RunningStep({ fileName, rowCount }: RunningStepProps) {
  return (
    <ResultPanel kind="running" title="Importing data...">
      <p className="inline-flex items-center justify-center gap-1.5">
        <FileText className="size-4 shrink-0" aria-hidden />
        {`${fileName} · ${countOf(rowCount, 'row')}`}
      </p>
      <p>This may take a few moments</p>
    </ResultPanel>
  );
}
