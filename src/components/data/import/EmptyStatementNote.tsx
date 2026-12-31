import { MessageBox } from '../../base';

export function EmptyStatementNote({ onlyHeader }: { onlyHeader: boolean }) {
  return (
    <MessageBox kind="warning">
      {onlyHeader ? 'The file has no transactions.' : 'No step takes a row of the file.'} Import it only if the account
      had no transactions in this period: its days will count as covered.
    </MessageBox>
  );
}
