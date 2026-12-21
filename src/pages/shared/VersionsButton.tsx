import { useState } from 'react';
import { History } from 'lucide-react';
import type { Result, SkippedItem, VersionKind, VersionList } from '@services';
import { Button } from '../../components/base';
import { VersionsDialog } from '../../components/data';

export type VersionsButtonProps = {
  kind: VersionKind;
  noun: string;
  onRestored: (failed: SkippedItem[]) => void;
};

const errorOf = (result: Result<unknown>) =>
  result.ok ? null : result.issues.map((issue) => issue.message).join('\n');

export function VersionsButton({ kind, noun, onRestored }: VersionsButtonProps) {
  const [list, setList] = useState<VersionList | null>(null);
  const load = async () => setList(await window.api.versions.list(kind));
  return (
    <>
      <Button variant="secondary" icon={History} size="wide" onClick={() => void load()}>
        Versions
      </Button>
      {list && (
        <VersionsDialog
          noun={noun}
          versions={list.versions}
          totalSize={list.total_size}
          onRestore={async (id) => {
            const result = await window.api.versions.restore(id);
            if (!result.ok) return errorOf(result);
            setList(null);
            onRestored(result.data.failed);
            return null;
          }}
          onDownload={(id) => void window.api.versions.download(id)}
          onDelete={async (id) => {
            const result = await window.api.versions.delete(id);
            if (result.ok) await load();
            return errorOf(result);
          }}
          onSave={async () => {
            const result = await window.api.versions.save(kind);
            if (result.ok) await load();
            return errorOf(result);
          }}
          onClose={() => setList(null)}
        />
      )}
    </>
  );
}
