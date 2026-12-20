import { createElement, useState } from 'react';
import type { ReactNode } from 'react';
import type { AutoApproval, Result } from '@services';
import { ApproveOnSaveDialog } from './ApproveOnSaveDialog';
import type { Question } from './ApproveOnSaveDialog';

type RuleRow = Awaited<ReturnType<typeof window.api.rules.list>>['items'][number];

type RuleChanges = Parameters<typeof window.api.proposals.saveRule>[1];

export type SaveRule = (id: number | null, values: RuleChanges) => Promise<Result<RuleRow>>;

export type RuleSaveNotice = { reviews: number; approved: AutoApproval };

const wentBackKeepingDialogAsItWas: Result<never> = { ok: false, issues: [] };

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
      if (!confirmed) return wentBackKeepingDialogAsItWas;
      setSaving(true);
      const result = await window.api.proposals.saveRule(id, values, { confirmed: true });
      if (!result.ok) return result;
      if (!result.data.saved) return wentBackKeepingDialogAsItWas;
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
