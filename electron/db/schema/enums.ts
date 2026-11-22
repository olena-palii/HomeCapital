export const taxTypes = ['tax', 'social', 'medical', 'military', 'other'] as const;
export type TaxType = (typeof taxTypes)[number];

export const commissionTypes = ['atm', 'investment', 'banking', 'other'] as const;
export type CommissionType = (typeof commissionTypes)[number];

export const origins = ['manual', 'fetched', 'imported', 'preloaded'] as const;
export type Origin = (typeof origins)[number];
