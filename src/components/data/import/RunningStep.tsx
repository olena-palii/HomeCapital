import { FileText } from 'lucide-react';
import { countOf } from '../../../format/formatters';
import { ResultPanel } from './ResultPanel';

export type RunningStepProps = {
  /** Name of the file being imported. */
  fileName: string;
  /** Number of its data rows being imported, without the header. */
  rowCount: number;
};

/** Step 5 while the import runs: the grey panel with a spinner and the file. */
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
