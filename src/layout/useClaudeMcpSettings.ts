import { useEffect, useState } from 'react';
import type { McpState } from '@ipc';
import type { ClaudeMcpProps } from '../components/settings';

export function useClaudeMcpSettings(): ClaudeMcpProps {
  const [state, setState] = useState<McpState | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  useEffect(() => {
    window.api.mcp.state().then(setState, (e: unknown) => setRefusal(messageOf(e)));
  }, []);

  return {
    state,
    refusal,
    onChange: (patch) =>
      void window.api.mcp.update(patch).then(
        (result) => {
          if (!result.ok) return setRefusal(result.issues.map((issue) => issue.message).join('; '));
          setState(result.data);
          setRefusal(null);
        },
        (e: unknown) => setRefusal(messageOf(e)),
      ),
    onCopy: (text) => navigator.clipboard.writeText(text).then(() => true),
  };
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
