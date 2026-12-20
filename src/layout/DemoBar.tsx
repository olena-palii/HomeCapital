import { useEffect, useState } from 'react';
import { FlaskConical, LoaderCircle, Trash2 } from 'lucide-react';
import { AlertDialog, Button } from '../components/base';

export function DemoBar() {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    void window.api.demo.state().then((state) => {
      if (current) setOpen(state.open);
    });
    return () => {
      current = false;
    };
  }, []);
  if (!open) return null;
  const remove = async () => {
    setBusy(true);
    try {
      await window.api.demo.remove();
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };
  return (
    <section
      aria-label="Demo"
      className="flex shrink-0 items-center gap-3 border-b border-warning-border bg-warning-soft px-4 py-2"
    >
      <FlaskConical className="size-4 shrink-0 text-warning" aria-hidden />
      <p className="font-body min-w-0 flex-1 text-warning-text">
        You are looking at demo data. Your own data is not changed.
      </p>
      <Button variant="secondary" size="fit" onClick={() => void window.api.demo.openOwn()}>
        Open My Data
      </Button>
      <Button variant="danger" size="fit" icon={Trash2} onClick={() => setConfirming(true)}>
        Remove Demo
      </Button>
      {confirming && (
        <AlertDialog
          tone="danger"
          icon={Trash2}
          title="Remove the demo?"
          busy={busy}
          onClose={() => setConfirming(false)}
          actions={
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <Button variant="danger" size="fit" disabled={busy} onClick={() => void remove()}>
                Remove Demo
              </Button>
            </>
          }
        >
          <p>This deletes the demo data.</p>
        </AlertDialog>
      )}
    </section>
  );
}

export function DemoGenerating() {
  const [generating, setGenerating] = useState(false);
  useEffect(() => window.api.onDemoGenerating(setGenerating), []);
  if (!generating) return null;
  return (
    <div
      role="status"
      aria-label="Generating the demo..."
      className="fixed inset-0 z-50 flex items-center justify-center gap-3 bg-surface"
    >
      <LoaderCircle className="size-5 animate-spin text-text-muted" aria-hidden />
      <p className="font-title text-text">Generating the demo...</p>
    </div>
  );
}

export function DemoWelcome() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let current = true;
    void window.api.demo.state().then((state) => {
      if (current) setShown(state.welcome);
    });
    return () => {
      current = false;
    };
  }, []);
  if (!shown) return null;
  const startOwn = () => {
    setShown(false);
    void window.api.demo.dismissWelcome();
  };
  const openDemo = () => {
    setShown(false);
    void window.api.demo.open();
  };
  return (
    <AlertDialog
      tone="neutral"
      icon={FlaskConical}
      title="Welcome to Home Capital"
      size="wide"
      onClose={startOwn}
      actions={
        <>
          <Button variant="primary" size="fit" autoFocus onClick={openDemo}>
            Open Demo
          </Button>
          <Button variant="secondary" size="fit" onClick={startOwn}>
            Start with My Data
          </Button>
        </>
      }
    >
      <p>Look around with demo data, or start with your own.</p>
      <p>You can open or remove the demo later from the File menu.</p>
    </AlertDialog>
  );
}
