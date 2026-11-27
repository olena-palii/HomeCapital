export const taxTypes = ['tax', 'social', 'medical', 'military', 'unknown'] as const;
export type TaxType = (typeof taxTypes)[number];

export const commissionTypes = ['atm', 'banking', 'broker', 'unknown'] as const;
export type CommissionType = (typeof commissionTypes)[number];

/** `crypto` is a transfer with a side on a crypto account: bought, sold, swapped, or moved crypto currency. */
export const transferTypes = ['transfer', 'atm', 'fx', 'crypto'] as const;
export type TransferType = (typeof transferTypes)[number];

/** Which side of a transfer a row of `transfer_sides` is: what was sent, or what was received. */
export const transferDirections = ['outgoing', 'incoming'] as const;
export type TransferDirection = (typeof transferDirections)[number];

/** `exchange` is a crypto exchange: the only kind whose accounts hold crypto currencies. */
export const institutionKinds = ['cash', 'bank', 'broker', 'exchange'] as const;
export type InstitutionKind = (typeof institutionKinds)[number];

/** `crypto` is an account of a crypto exchange that holds crypto currencies; the others hold money. */
export const accountTypes = ['account', 'card', 'crypto'] as const;
export type AccountType = (typeof accountTypes)[number];
/** Where the expenses of a category are kept: as expenses, or moved to taxes or commissions. */
export const categoryTargets = ['expenses', 'taxes', 'commissions'] as const;
export type CategoryTarget = (typeof categoryTargets)[number];

export const accountStatuses = ['active', 'closed'] as const;
export type AccountStatus = (typeof accountStatuses)[number];

export const assetClasses = ['bonds', 'reit', 'commodities', 'equities'] as const;
export type AssetClass = (typeof assetClasses)[number];

/** Whether the prices source knows the ticker of a stock; `unverified` when it answered that it does not. */
export const stockStatuses = ['ok', 'unverified'] as const;
export type StockStatus = (typeof stockStatuses)[number];

export const origins = ['manual', 'fetched', 'imported', 'preloaded'] as const;
export type Origin = (typeof origins)[number];

export const investmentOperations = ['buy', 'sell'] as const;
export type InvestmentOperation = (typeof investmentOperations)[number];
