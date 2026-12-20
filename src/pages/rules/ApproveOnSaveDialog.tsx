import { CircleAlert } from 'lucide-react';
import { AlertDialog, Button } from '../../components/base';
import { countOf } from '../../format/formatters';

export type Question = { approves: number; ignores: number; reviews: number; answer: (confirmed: boolean) => void };

function ReviewOnSaveDialog({ question, saving }: { question: Question; saving: boolean }) {
  const { reviews, answer } = question;
  return (
    <AlertDialog
      tone="warning"
      icon={CircleAlert}
      title={`Move ${countOf(reviews, 'transaction')} to Pending?`}
      onClose={() => answer(false)}
      busy={saving}
      actions={
        <>
          <Button variant="secondary" onClick={() => answer(false)} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => answer(true)} disabled={saving}>
            {saving ? 'Saving...' : 'Save and Move'}
          </Button>
        </>
      }
    >
      <p>
        Saving Vacations puts {countOf(reviews, 'approved transaction')} back on Pending to choose their category again.
        Their expenses stay as they are.
      </p>
    </AlertDialog>
  );
}

export function ApproveOnSaveDialog({ question, saving }: { question: Question; saving: boolean }) {
  const { approves, ignores, answer } = question;
  if (question.reviews > 0) return <ReviewOnSaveDialog question={question} saving={saving} />;
  return (
    <AlertDialog
      tone="warning"
      icon={CircleAlert}
      title={`Approve ${countOf(approves + ignores, 'transaction')}?`}
      onClose={() => answer(false)}
      busy={saving}
      actions={
        <>
          <Button variant="secondary" onClick={() => answer(false)} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => answer(true)} disabled={saving}>
            {saving ? 'Saving...' : 'Save and Approve'}
          </Button>
        </>
      }
    >
      <p>
        This rule has auto approval. Saving it {approves > 0 ? 'approves' : 'ignores'}{' '}
        {countOf(approves > 0 ? approves : ignores, 'pending transaction')} now.
      </p>
      {approves > 0 && ignores > 0 && <p>It ignores {countOf(ignores, 'pending transaction')}.</p>}
    </AlertDialog>
  );
}
