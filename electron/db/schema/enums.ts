export const taxTypes = ['tax', 'social', 'medical', 'military', 'other'] as const;
export type TaxType = (typeof taxTypes)[number];

export const commissionTypes = ['atm', 'investment', 'banking', 'other'] as const;
export type CommissionType = (typeof commissionTypes)[number];

export const institutionKinds = ['cash', 'bank', 'broker'] as const;
export type InstitutionKind = (typeof institutionKinds)[number];

export const accountTypes = ['account', 'card'] as const;
export type AccountType = (typeof accountTypes)[number];

export const accountStatuses = ['active', 'closed'] as const;
export type AccountStatus = (typeof accountStatuses)[number];

export const origins = ['manual', 'fetched', 'imported', 'preloaded'] as const;
export type Origin = (typeof origins)[number];
