import type { ComponentType } from 'react';
import { ButtonsPage } from './pages/Buttons';
import { DataTablePage, DetailsPanelPage, TotalBlockPage } from './pages/Data';
import { BalanceCheckPage } from './pages/BalanceCheck';
import { ClassificationRulesPage } from './pages/ClassificationRules';
import { TransactionLinksPage } from './pages/TransactionLinks';
import { DialogsPage, RecordDialogsPage } from './pages/Dialogs';
import { RuleFromRecordPage } from './pages/RuleFromRecord';
import { TransferCardsPage } from './pages/TransferCards';
import { StartBalancesPage } from './pages/StartBalances';
import { DropdownsPage } from './pages/Dropdowns';
import { BadgesPage, IndicatorsPage, MessagesPage, RefreshPillPage } from './pages/Feedback';
import { FieldsPage } from './pages/Fields';
import { ColorsPage, TypographyPage } from './pages/Foundations';
import { FormatEditorPage, StatementWizardPage } from './pages/StatementFormats';
import {
  ReportBarsPage,
  ReportBlocksPage,
  ReportChartsPage,
  ReportPagePage,
  ReportSectionPage,
  ReportTablePage,
  ReportTooltipPage,
} from './pages/Reports';
import { SelectionControlsPage } from './pages/SelectionControls';

export type GalleryPage = {
  /** Hash slug, e.g. `controls/buttons`. */
  id: string;
  /** Label shown in the sidebar and page title. */
  label: string;
  component: ComponentType;
};

export type GalleryGroup = {
  title: string;
  items: GalleryPage[];
};

/** Every group and component page of the gallery, in sidebar order. */
export const galleryGroups: GalleryGroup[] = [
  {
    title: 'Foundations',
    items: [
      { id: 'foundations/colors', label: 'Colors', component: ColorsPage },
      { id: 'foundations/typography', label: 'Typography', component: TypographyPage },
    ],
  },
  {
    title: 'Controls',
    items: [
      { id: 'controls/buttons', label: 'Buttons', component: ButtonsPage },
      { id: 'controls/dropdowns', label: 'Dropdowns', component: DropdownsPage },
      { id: 'controls/fields', label: 'Form fields', component: FieldsPage },
      { id: 'controls/selection', label: 'Selection & tabs', component: SelectionControlsPage },
    ],
  },
  {
    title: 'Feedback',
    items: [
      { id: 'feedback/badges', label: 'Status & sync badges', component: BadgesPage },
      { id: 'feedback/messages', label: 'Message boxes', component: MessagesPage },
      { id: 'feedback/indicators', label: 'Tooltip, spinner & empty', component: IndicatorsPage },
      { id: 'feedback/refresh', label: 'Refresh pill', component: RefreshPillPage },
    ],
  },
  {
    title: 'Dialogs',
    items: [
      { id: 'dialogs/base', label: 'Dialogs & alerts', component: DialogsPage },
      { id: 'dialogs/records', label: 'Record dialogs', component: RecordDialogsPage },
      { id: 'dialogs/transfer-cards', label: 'Transfer cards', component: TransferCardsPage },
      { id: 'dialogs/start-balances', label: 'Start balances', component: StartBalancesPage },
      { id: 'dialogs/statement-wizard', label: 'Statement wizard', component: StatementWizardPage },
      { id: 'dialogs/format-editor', label: 'Format editor', component: FormatEditorPage },
      { id: 'dialogs/rule-from-record', label: 'Rule from a record', component: RuleFromRecordPage },
    ],
  },
  {
    title: 'Data',
    items: [
      { id: 'data/total', label: 'Total block', component: TotalBlockPage },
      { id: 'data/table', label: 'Data table & toolbar', component: DataTablePage },
      { id: 'data/details', label: 'Details panel', component: DetailsPanelPage },
      { id: 'data/transaction-links', label: 'Transaction links', component: TransactionLinksPage },
      { id: 'data/classification-rules', label: 'Classification rules', component: ClassificationRulesPage },
      { id: 'data/balance-check', label: 'Balance check', component: BalanceCheckPage },
    ],
  },
  {
    title: 'Reports',
    items: [
      { id: 'reports/charts', label: 'Charts', component: ReportChartsPage },
      { id: 'reports/bars', label: 'Bars', component: ReportBarsPage },
      { id: 'reports/tooltip', label: 'Tooltip', component: ReportTooltipPage },
      { id: 'reports/table', label: 'Report table', component: ReportTablePage },
      { id: 'reports/blocks', label: 'Report blocks', component: ReportBlocksPage },
      { id: 'reports/section', label: 'Report section', component: ReportSectionPage },
      { id: 'reports/page', label: 'Report page', component: ReportPagePage },
    ],
  },
];

const allPages: GalleryPage[] = galleryGroups.flatMap((group) => group.items);

export const defaultGalleryPage: GalleryPage = allPages[0];

/** Finds a gallery page by hash id, or `undefined` if unknown. */
export function findGalleryPage(id: string): GalleryPage | undefined {
  return allPages.find((page) => page.id === id);
}
