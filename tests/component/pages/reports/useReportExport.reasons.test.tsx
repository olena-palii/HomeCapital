import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { toPng } from 'html-to-image';
import { useReportExport } from '../../../../src/pages/reports/useReportExport';
import { installFakeApi } from '../../fake-api';

vi.mock('html-to-image', () => ({ toPng: vi.fn() }));

describe('useReportExport reasons', () => {
  it('names a drawing failure itself, as html-to-image rejects with the error event of an image, which has no message', async () => {
    installFakeApi({});
    vi.mocked(toPng).mockRejectedValueOnce(new Event('error'));
    function Probe() {
      const { png, alert } = useReportExport();
      return (
        <>
          <button type="button" onClick={() => png('chart', document.body, 'chart.png')}>
            Export
          </button>
          {alert}
        </>
      );
    }
    await render(<Probe />);
    await page.getByRole('button', { name: 'Export' }).click();
    await expect.element(page.getByText('The chart could not be drawn')).toBeVisible();
  });
});
