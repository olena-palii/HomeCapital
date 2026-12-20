import { Building, ChartPie, Gem, ScrollText } from 'lucide-react';
import type { StockDto } from '@services';
import type { SelectOption } from '../components/base';

export type AssetClass = NonNullable<StockDto['asset_class']>;

export const assetClassOptions: SelectOption<AssetClass>[] = [
  { value: 'bonds', label: 'Bonds', description: 'Fixed income', icon: ScrollText },
  { value: 'reit', label: 'REIT', description: 'Real estate', icon: Building },
  { value: 'commodities', label: 'Commodities', description: 'Gold, oil, metals', icon: Gem },
  { value: 'equities', label: 'Equities', description: 'Shares of companies', icon: ChartPie },
];

export const assetClassOption = (assetClass: AssetClass | null | undefined) =>
  assetClassOptions.find((option) => option.value === assetClass);
