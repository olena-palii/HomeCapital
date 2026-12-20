import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { classes } from '../../../styles/classes';
import { Button } from '../../base';
import { clearSoSameFileFiresChange } from './fileInput';

export type UploadStepProps = {
  onFile: (file: File) => void;
  error: string | null;
  onError: (error: string | null) => void;
};

const isCsv = (file: File) => file.name.toLowerCase().endsWith('.csv');

export function UploadStep({ onFile, error, onError }: UploadStepProps) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const take = (files: File[]) => {
    const file = files.find(isCsv);
    if (!file) return onError('Only CSV files can be imported.');
    onError(null);
    onFile(file);
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={(event) => {
          const movedOntoChild = event.currentTarget.contains(event.relatedTarget as Node | null);
          if (!movedOntoChild) setOver(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          take([...event.dataTransfer.files]);
        }}
        className={classes(
          'flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-6 py-10',
          over ? 'border-primary bg-surface-muted' : 'border-border-strong',
        )}
      >
        <Upload className="size-10 text-text-faint" aria-hidden />
        <p className="font-subheading text-heading">Drop your CSV file here</p>
        <p className="font-body text-text-muted">One .csv file, comma, semicolon, tab, or pipe separated</p>
        <Button variant="primary" size="wide" className="mt-2" onClick={() => input.current?.click()}>
          Browse Files
        </Button>
        <input
          ref={input}
          type="file"
          accept=".csv"
          aria-label="CSV file"
          tabIndex={-1}
          className="hidden"
          onChange={(event) => {
            take([...(event.target.files ?? [])]);
            clearSoSameFileFiresChange(event.target);
          }}
        />
      </div>
      {error && <p className="font-body text-danger-light">{error}</p>}
    </div>
  );
}
