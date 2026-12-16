import {
  CreditCard,
  ArrowDownUp,
  ArrowLeftRight,
  Bitcoin,
  Building2,
  ChartCandlestick,
  ChartLine,
  ChartNoAxesCombined,
  CircleDollarSign,
  Coins,
  FileCog,
  FileStack,
  FileText,
  GitCompareArrows,
  HandCoins,
  Handshake,
  Landmark,
  ListChecks,
  ListFilter,
  Percent,
  PiggyBank,
  Repeat2,
  Receipt,
  Scale,
  ScrollText,
  Tag,
  TrendingUp,
  Wallet,
  WalletCards,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { PageType } from './years';

// The menu of user-interface.md 3.3.

export type MenuTab = 'data' | 'reports';

export type PageId =
  | 'data/expenses'
  | 'data/categories'
  | 'data/incomes'
  | 'data/income-categories'
  | 'data/balances'
  | 'data/transfers'
  | 'data/investments'
  | 'data/crypto-investments'
  | 'data/dividends'
  | 'data/stocks'
  | 'data/currencies'
  | 'data/crypto-currencies'
  | 'data/rates'
  | 'data/stock-prices'
  | 'data/taxes'
  | 'data/commissions'
  | 'data/accounts'
  | 'data/debts'
  | 'data/cards'
  | 'data/institutions'
  | 'data/transactions'
  | 'data/reconciliation'
  | 'data/classification-rules'
  | 'data/statements'
  | 'data/statement-formats'
  | 'reports/cash-flow'
  | 'reports/expenses'
  | 'reports/incomes'
  | 'reports/taxes-fees'
  | 'reports/investments'
  | 'reports/capital'
  | 'reports/debts'
  | 'comparison/years';

export type MenuItem = {
  id: PageId;
  /** Name in the menu. */
  label: string;
  /** Title of the page (user-interface.md 3.1, Page titles). */
  title: string;
  icon: LucideIcon;
};

export type MenuSection = {
  /** Written in normal case; the Overline style shows it in capitals. */
  title: string;
  items: MenuItem[];
};

const dataItem = (id: PageId, label: string, icon: LucideIcon): MenuItem => ({ id, label, title: label, icon });

export const menu: Record<MenuTab, MenuSection[]> = {
  data: [
    {
      title: 'Statements',
      items: [
        dataItem('data/transactions', 'Transactions', ScrollText),
        dataItem('data/reconciliation', 'Reconciliation', ListChecks),
        dataItem('data/balances', 'Balance Check', PiggyBank),
        dataItem('data/classification-rules', 'Classification Rules', ListFilter),
        dataItem('data/statements', 'Statements', FileStack),
        dataItem('data/statement-formats', 'Statement Formats', FileCog),
      ],
    },
    {
      title: 'Expenses',
      items: [dataItem('data/expenses', 'Expenses', Receipt), dataItem('data/categories', 'Categories', Tag)],
    },
    {
      title: 'Earnings',
      items: [
        dataItem('data/incomes', 'Incomes', Wallet),
        // Named in the menu like the expense categories; the title tells them apart.
        { id: 'data/income-categories', label: 'Categories', title: 'Income Categories', icon: Tag },
      ],
    },
    {
      title: 'Accounts',
      items: [
        dataItem('data/transfers', 'Transfers', Repeat2),
        dataItem('data/accounts', 'Accounts', WalletCards),
        dataItem('data/debts', 'Debts', Handshake),
        dataItem('data/cards', 'Cards', CreditCard),
        dataItem('data/institutions', 'Banks & Brokers', Building2),
      ],
    },
    {
      title: 'Investments',
      items: [
        dataItem('data/investments', 'Investments', TrendingUp),
        dataItem('data/dividends', 'Dividends', CircleDollarSign),
        dataItem('data/stocks', 'Stocks', ChartCandlestick),
        dataItem('data/stock-prices', 'Stock Prices', ChartLine),
      ],
    },
    {
      title: 'Crypto',
      items: [
        dataItem('data/crypto-investments', 'Crypto Investments', ChartNoAxesCombined),
        dataItem('data/crypto-currencies', 'Crypto Currencies', Bitcoin),
      ],
    },
    {
      title: 'Rates',
      items: [dataItem('data/currencies', 'Currencies', Coins), dataItem('data/rates', 'Rates', ArrowLeftRight)],
    },
    {
      title: 'Fees',
      items: [dataItem('data/taxes', 'Taxes', FileText), dataItem('data/commissions', 'Commissions', Scale)],
    },
  ],
  reports: [
    {
      title: 'Reports',
      items: [
        { id: 'reports/cash-flow', label: 'Cash Flow', title: 'Cash Flow Report', icon: ArrowDownUp },
        { id: 'reports/expenses', label: 'Expenses', title: 'Expenses Report', icon: Receipt },
        { id: 'reports/incomes', label: 'Incomes', title: 'Incomes Report', icon: HandCoins },
        { id: 'reports/taxes-fees', label: 'Taxes & Fees', title: 'Taxes & Fees Report', icon: Percent },
        { id: 'reports/investments', label: 'Investments', title: 'Investments Report', icon: TrendingUp },
        { id: 'reports/capital', label: 'Capital', title: 'Capital Report', icon: Landmark },
        { id: 'reports/debts', label: 'Debts', title: 'Debts Report', icon: Handshake },
      ],
    },
    {
      title: 'Comparison',
      items: [{ id: 'comparison/years', label: 'Year Comparison', title: 'Year Comparison', icon: GitCompareArrows }],
    },
  ],
};

/** The page the app opens on. */
export const startPage: PageId = 'data/transactions';

/**
 * The menu item of a page.
 * @param id - the page.
 */
export function findMenuItem(id: PageId): MenuItem {
  const item = Object.values(menu)
    .flatMap((sections) => sections.flatMap((section) => section.items))
    .find((candidate) => candidate.id === id);
  if (!item) throw new Error(`No menu item for page ${id}`);
  return item;
}

/**
 * The type of a page, which decides its year filter (user-interface.md 3.4).
 * @param id - the page.
 */
export function pageTypeOf(id: PageId): PageType {
  if (id.startsWith('reports/')) return 'report';
  if (id.startsWith('comparison/')) return 'comparison';
  return 'data';
}

/**
 * The sidebar tab whose menu holds a page.
 * @param id - the page.
 */
export function tabOf(id: PageId): MenuTab {
  return pageTypeOf(id) === 'data' ? 'data' : 'reports';
}
