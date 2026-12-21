import { useCallback, useEffect, useRef, useState } from 'react';
import dayjs from 'dayjs';
import type { BankIssue, BankProvider, Result } from '@services';
import { problemText } from '../components/settings';
import type { BankConnectionsProps } from '../components/settings';

const DAYS_OF_A_FIRST_SYNC = 31;

type Loaded = Pick<BankConnectionsProps, 'state' | 'institutions' | 'accounts'>;

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

const refusalOf = (result: Result<unknown>, provider: BankProvider): string | null =>
  result.ok
    ? null
    : result.issues
        .map((issue: BankIssue) => (issue.problem ? problemText(issue.problem, provider) : issue.message))
        .join('; ');

export function useBankConnections(): BankConnectionsProps {
  const [loaded, setLoaded] = useState<Loaded>({ state: null, institutions: [], accounts: [] });
  const [refusal, setRefusal] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(() => {
    const request = ++latest.current;
    return Promise.all([
      window.api.bankConnections.state(),
      window.api.institutions.choices(['bank']),
      window.api.accounts.choices(),
    ]).then(
      ([state, institutions, accounts]) => {
        if (request === latest.current) setLoaded({ state, institutions, accounts });
      },
      (e: unknown) => setRefusal(messageOf(e)),
    );
  }, []);

  useEffect(() => {
    void load();
    return window.api.onBankSyncChanged(() => void load());
  }, [load]);

  const providerOf = (id: number): BankProvider =>
    loaded.state?.connections.find((connection) => connection.id === id)?.provider ?? 'monobank';

  const answer = async (call: Promise<Result<unknown>>, provider: BankProvider): Promise<string | null> => {
    const result = await call;
    if (result.ok) {
      setRefusal(null);
      await load();
    }
    return refusalOf(result, provider);
  };

  const show = (call: Promise<Result<unknown>>, provider: BankProvider) =>
    void answer(call, provider).then(setRefusal, (e: unknown) => setRefusal(messageOf(e)));

  return {
    ...loaded,
    refusal,
    onSync: (id) => show(window.api.bankConnections.sync(id), providerOf(id)),
    onCheck: async (provider, token) => {
      const result = await window.api.bankConnections.check(provider, token);
      return result.ok
        ? { ok: true, draft: result.data }
        : { ok: false, refusal: refusalOf(result, provider) as string };
    },
    onConnect: (draft, choice) => answer(window.api.bankConnections.connect(draft, choice), 'monobank'),
    onLoadAccounts: (id) => window.api.bankConnections.accounts(id),
    onUpdateAccounts: (id, mappings) => answer(window.api.bankConnections.updateAccounts(id, mappings), providerOf(id)),
    onChangeToken: (id, token) => answer(window.api.bankConnections.changeToken(id, token), providerOf(id)),
    onDisconnect: (id) => show(window.api.bankConnections.disconnect(id), providerOf(id)),
    importFromOf: async (accountId) => {
      const beforeAFirstSync = dayjs().subtract(DAYS_OF_A_FIRST_SYNC, 'day').format('YYYY-MM-DD');
      if (accountId === null) return beforeAFirstSync;
      const { items } = await window.api.transactions.list({
        account_id: [accountId],
        sortBy: 'date',
        sortOrder: 'desc',
        size: 1,
      });
      return items.length > 0 ? dayjs(items[0].date).add(1, 'day').format('YYYY-MM-DD') : beforeAFirstSync;
    },
  };
}
