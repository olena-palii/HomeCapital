// Stocks as pages show them: the icon and name of each asset class (user-interface.md 1.6, 5.13).

import { Building, ChartPie, Gem, ScrollText } from 'lucide-react';
import type { StockDto } from '@services';
import type { SelectOption } from '../components/base';

export type AssetClass = NonNullable<StockDto['asset_class']>;

/**
 * The asset classes, in the order a filter and a dropdown list them, each with its icon; a dropdown also says what
 * each holds.
 */
export const assetClassOptions: SelectOption<AssetClass>[] = [
  { value: 'bonds', label: 'Bonds', description: 'Fixed income', icon: ScrollText },
  { value: 'reit', label: 'REIT', description: 'Real estate', icon: Building },
  { value: 'commodities', label: 'Commodities', description: 'Gold, oil, metals', icon: Gem },
  { value: 'equities', label: 'Equities', description: 'Shares of companies', icon: ChartPie },
];

/** The option of an asset class; none for a stock without one. */
export const assetClassOption = (assetClass: AssetClass | null | undefined) =>
  assetClassOptions.find((option) => option.value === assetClass);
