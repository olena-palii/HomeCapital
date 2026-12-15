import { createElement, useState } from 'react';
import type { ReactNode } from 'react';
import type { AutoApproval, Result } from '@services';
import { ApproveOnSaveDialog } from './ApproveOnSaveDialog';
import type { Question } from './ApproveOnSaveDialog';

/** A rule as `rules.list` answers it. */
type RuleRow = Awaited<ReturnType<typeof window.api.rules.list>>['items'][number];

/** What the save of a rule sends. */
type RuleChanges = Parameters<typeof window.api.proposals.saveRule>[1];

/** Stores a rule, a new one without an id, once the user confirmed what it approves. */
export type SaveRule = (id: number | null, values: RuleChanges) => Promise<Result<RuleRow>>;

/** What a confirmed save did besides storing the rule: the approved transactions Vacations put back on Pending, or what it approved. */
export type RuleSaveNotice = { reviews: number; approved: AutoApproval };

/** The answer of a save the user went back from: it failed with nothing to say, so its dialog stays as it was. */
const notSaved: Result<never> = { ok: false, issues: [] };

/**
 * The save of a rule of the dialogs of rules: when that would approve transactions on Pending, or put approved ones
 * back on it, it asks first, with the dialog of the rule still open behind. A refusal goes to that dialog.
 * @param onDone - told what a confirmed save did: how many approved transactions Vacations put back on Pending, or
 * what it approved. The one of the first render is kept by a save asked then.
 * @returns the save, and the question it asks, to show over the dialog.
 */
export function useRuleSave(onDone: (notice: RuleSaveNotice) => void): { saveRule: SaveRule; question: ReactNode } {
  const [question, setQuestion] = useState<Question | null>(null);
  const [saving, setSaving] = useState(false);
  const saveRule: SaveRule = async (id, values) => {
    const first = await window.api.proposals.saveRule(id, values);
    if (!first.ok) return first;
    if (first.data.saved) return { ok: true, data: first.data.rule };
    const { approves, ignores, reviews } = first.data;
    try {
      const confirmed = await new Promise<boolean>((answer) => setQuestion({ approves, ignores, reviews, answer }));
      if (!confirmed) return notSaved;
      setSaving(true);
      const result = await window.api.proposals.saveRule(id, values, { confirmed: true });
      if (!result.ok) return result;
      // A confirmed save always stores the rule.
      if (!result.data.saved) return notSaved;
      const { rule, auto_approved: approved, reviews: moved } = result.data;
      if (moved > 0 || approved)
        onDone({
          reviews: moved,
          approved: approved ?? { approved: 0, ignored: 0, failed: 0, approval_id: null },
        });
      return { ok: true, data: rule };
    } finally {
      setSaving(false);
      setQuestion(null);
    }
  };
  return { saveRule, question: question && createElement(ApproveOnSaveDialog, { question, saving }) };
}
