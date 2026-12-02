import { describe, it, expect } from 'vitest';
import { investmentSetup, unwrap, YEAR } from './helpers';

describe('InvestmentReportService.commissions', () => {
  it('a commission of investing linked to an investment is trading, every other one is service, whatever its type', () => {
    const { reports, ibkr, buy, dividend, commission } = investmentSetup();
    const trade = buy(10, 100);
    const paid = dividend(50);
    commission(3, { type: 'broker', institution_id: ibkr.id, investment_id: trade.id });
    commission(2, { type: 'unknown', investment_id: trade.id });
    commission(4, { type: 'broker', institution_id: ibkr.id });
    commission(1, { type: 'broker', institution_id: ibkr.id, dividend_id: paid.id });
    commission(7, { type: 'banking', investment: false });
    expect(unwrap(reports.commissions(YEAR))).toMatchObject({
      trading: 5,
      service: 5,
      total: 10,
      trading_percent: 50,
    });
  });

  it('the average per trade is the trading commissions divided by the trades of the period, and null without a trade', () => {
    const { reports, buy, sell, commission } = investmentSetup();
    const first = buy(10, 100);
    buy(5, 100, { date: '2025-07-10' });
    sell(5, 100, { date: '2025-08-10' });
    buy(1, 100, { date: '2024-12-10' });
    commission(6, { investment_id: first.id });
    commission(3);
    expect(unwrap(reports.commissions(YEAR))).toMatchObject({ trade_count: 3, average_per_trade: 2 });
    commission(4, { date: '2026-01-10' });
    expect(unwrap(reports.commissions({ ...YEAR, from: '2026-01-01', to: '2026-03-15' }))).toMatchObject({
      trade_count: 0,
      average_per_trade: null,
    });
  });

  it('a trading commission is of the broker of its trade, a service one of its institution, its account, External, or Unknown; rows come largest total first with their trades', () => {
    const { reports, ibkr, freedom, bank, black, buy, commission } = investmentSetup();
    const trade = buy(10, 100);
    buy(1, 100, { date: '2025-07-10' });
    buy(1, 100, { date: '2025-07-10', broker_id: freedom.id });
    commission(6, { type: 'broker', institution_id: freedom.id, investment_id: trade.id });
    commission(4, { type: 'broker', institution_id: freedom.id });
    commission(2, { type: 'banking', account_id: black.id });
    commission(1, { external: true });
    commission(0.5);
    const report = unwrap(reports.commissions(YEAR));
    const row = (institution_id: number | null, institution: string, values: Record<string, unknown>) => ({
      institution_id,
      institution,
      external: institution === 'External',
      trading: 0,
      service: 0,
      trade_count: 0,
      average_per_trade: null,
      ...values,
    });
    expect(report.rows).toEqual([
      row(ibkr.id, 'Interactive Brokers', {
        trading: 6,
        total: 6,
        percent: (6 / 13.5) * 100,
        trade_count: 2,
        average_per_trade: 3,
      }),
      row(freedom.id, 'Freedom Finance', {
        service: 4,
        total: 4,
        percent: (4 / 13.5) * 100,
        trade_count: 1,
        average_per_trade: 0,
      }),
      row(bank.id, 'Monobank', { service: 2, total: 2, percent: (2 / 13.5) * 100 }),
      row(null, 'External', { service: 1, total: 1, percent: (1 / 13.5) * 100 }),
      row(null, 'Unknown', { service: 0.5, total: 0.5, percent: (0.5 / 13.5) * 100 }),
    ]);
  });

  it('the taxes of investing are those linked to a dividend or to an investment; the hidden fee of a transfer to a broker is in nothing', () => {
    const { services, reports, black, ibkrAccount, buy, dividend, commission, tax } = investmentSetup();
    const trade = buy(10, 100);
    const paid = dividend(50);
    tax(5, { dividend_id: paid.id });
    tax(2, { investment_id: trade.id });
    tax(-1, { date: '2025-07-10', dividend_id: paid.id });
    tax(30);
    commission(3, { investment_id: trade.id });
    unwrap(
      services.transfers.create({
        from_account_id: black.id,
        sent_date: '2025-06-10',
        sent_amount: 100,
        sent_currency: 'EUR',
        to_account_id: ibkrAccount.id,
        received_date: '2025-06-10',
        received_amount: 90,
        received_currency: 'EUR',
      }),
    );
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.taxes).toBe(6);
    expect(summary.commissions).toEqual({ total: 3, trading: 3, service: 0, average_per_trade: 3 });
  });

  it('unconverted names the commissions without a rate and no tax', () => {
    const { reports, buy, dividend, tax, commission } = investmentSetup();
    const trade = buy(10, 100);
    const paid = dividend(50);
    tax(5, { original_currency: 'GBP', dividend_id: paid.id });
    tax(1, { original_currency: 'GBP', investment_id: trade.id });
    commission(2, { original_currency: 'JPY', investment_id: trade.id });
    expect(unwrap(reports.commissions(YEAR)).unconverted).toEqual({ count: 1, currencies: ['JPY'] });
  });
});
