export const taxTypes = ['tax', 'social', 'medical', 'military', 'unknown'] as const;
export type TaxType = (typeof taxTypes)[number];

/** What a tax was charged on. */
export const taxBases = ['incomes', 'investments', 'dividends', 'unknown'] as const;
export type TaxBase = (typeof taxBases)[number];

export const commissionTypes = ['atm', 'banking', 'broker', 'unknown'] as const;
export type CommissionType = (typeof commissionTypes)[number];

export const transferTypes = ['transfer', 'atm', 'fx'] as const;
export type TransferType = (typeof transferTypes)[number];

/** Which side of a transfer a row of `transfer_sides` is: what was sent, or what was received. */
export const transferDirections = ['outgoing', 'incoming'] as const;
export type TransferDirection = (typeof transferDirections)[number];

/** `exchange` is a crypto exchange: where crypto investments are made. */
export const institutionKinds = ['cash', 'bank', 'broker', 'exchange'] as const;
export type InstitutionKind = (typeof institutionKinds)[number];

export const accountStatuses = ['active', 'closed'] as const;
export type AccountStatus = (typeof accountStatuses)[number];

export const assetClasses = ['bonds', 'reit', 'commodities', 'equities'] as const;
export type AssetClass = (typeof assetClasses)[number];

/** Whether the prices source knows the ticker of a stock; `unverified` when it answered that it does not. */
export const stockStatuses = ['ok', 'unverified'] as const;
export type StockStatus = (typeof stockStatuses)[number];

export const origins = ['manual', 'fetched', 'imported', 'preloaded'] as const;
export type Origin = (typeof origins)[number];

/** What an import did to a transaction: `updated` filled values or wrote a new status, `changed` wrote another value. */
/** Which end of a file holds its oldest row; `auto` reads it from the dates of the first and the last row. */
export const rowOrders = ['auto', 'oldest-first', 'newest-first'] as const;
export type RowOrder = (typeof rowOrders)[number];

export const statementOperations = ['created', 'updated', 'changed'] as const;
export type StatementOperation = (typeof statementOperations)[number];

export const investmentOperations = ['buy', 'sell'] as const;
export type InvestmentOperation = (typeof investmentOperations)[number];

/** The icons a category can take: each is the name of a Lucide icon. */
export const categoryIcons = [
  'wallet',
  'wallet-cards',
  'piggy-bank',
  'banknote',
  'coins',
  'hand-coins',
  'credit-card',
  'landmark',
  'vault',
  'chart-line',
  'chart-pie',
  'trending-up',
  'percent',
  'badge-percent',
  'circle-dollar-sign',
  'euro',
  'bitcoin',
  'scale',
  'car',
  'car-front',
  'car-taxi-front',
  'bus',
  'bus-front',
  'train-front',
  'tram-front',
  'cable-car',
  'plane',
  'bike',
  'motorbike',
  'fuel',
  'circle-parking',
  'map-pin',
  'route',
  'ship',
  'sailboat',
  'truck',
  'shopping-cart',
  'shopping-basket',
  'shopping-bag',
  'store',
  'tag',
  'package',
  'gift',
  'shirt',
  'footprints',
  'watch',
  'glasses',
  'gem',
  'smartphone',
  'laptop',
  'headphones',
  'tv',
  'apple',
  'banana',
  'grape',
  'citrus',
  'cherry',
  'carrot',
  'salad',
  'beef',
  'drumstick',
  'ham',
  'fish',
  'egg',
  'milk',
  'wheat',
  'croissant',
  'sandwich',
  'cookie',
  'candy',
  'donut',
  'cake-slice',
  'ice-cream-cone',
  'coffee',
  'cup-soda',
  'wine',
  'beer',
  'utensils',
  'chef-hat',
  'pizza',
  'hamburger',
  'soup',
  'house',
  'sofa',
  'armchair',
  'bed',
  'lamp',
  'lamp-desk',
  'lightbulb',
  'bath',
  'shower-head',
  'washing-machine',
  'refrigerator',
  'microwave',
  'fan',
  'heater',
  'door-open',
  'key-round',
  'wrench',
  'hammer',
  'paint-roller',
  'brush-cleaning',
  'trash-2',
  'plug',
  'heart-pulse',
  'activity',
  'pill',
  'syringe',
  'stethoscope',
  'thermometer',
  'bandage',
  'hospital',
  'cross',
  'brain',
  'eye',
  'ear',
  'bone',
  'scissors',
  'sparkles',
  'sparkle',
  'spray-can',
  'droplets',
  'bubbles',
  'flower',
  'brush',
  'paintbrush',
  'hand',
  'smile',
  'ticket',
  'film',
  'clapperboard',
  'popcorn',
  'drama',
  'music',
  'mic',
  'guitar',
  'gamepad-2',
  'dices',
  'puzzle',
  'camera',
  'palette',
  'party-popper',
  'receipt',
  'receipt-text',
  'receipt-euro',
  'file-text',
  'scroll-text',
  'calendar-days',
  'zap',
  'droplet',
  'flame',
  'wifi',
  'router',
  'phone',
  'cloud',
  'code',
  'shield',
  'umbrella',
  'mail',
  'dumbbell',
  'biceps-flexed',
  'person-standing',
  'trophy',
  'medal',
  'volleyball',
  'goal',
  'timer',
  'waves-ladder',
  'mountain',
  'tree-palm',
  'luggage',
  'hotel',
  'tent',
  'tent-tree',
  'mountain-snow',
  'sun',
  'cloud-sun',
  'moon',
  'waves',
  'map',
  'glass-water',
  'book-open',
  'graduation-cap',
  'book-open-text',
  'library',
  'notebook-pen',
  'pencil',
  'school',
  'languages',
  'calculator',
  'microscope',
  'presentation',
  'backpack',
  'award',
  'baby',
  'users',
  'users-round',
  'heart',
  'hand-heart',
  'hand-helping',
  'church',
  'cake',
  'toy-brick',
  'dog',
  'cat',
  'paw-print',
  'house-heart',
  'tractor',
  'sprout',
  'leaf',
  'shrub',
  'flower-2',
  'hop',
  'bean',
  'shovel',
  'warehouse',
  'fence',
  'rabbit',
  'bird',
  'tree-pine',
  'folder',
  'star',
  'bookmark',
  'flag',
  'box',
  'globe',
  'settings',
  'briefcase',
  'building-2',
  'rocket',
  'anchor',
  'circle-ellipsis',
  'circle-help',
] as const;
export type CategoryIcon = (typeof categoryIcons)[number];

/** The icon of a category that was given none. */
export const defaultCategoryIcon: CategoryIcon = 'tag';

/** Who owes a debt: `lent` is owed to the user, `borrowed` is owed by the user. */
export const debtDirections = ['lent', 'borrowed'] as const;
export type DebtDirection = (typeof debtDirections)[number];

/** What a debt record is: the money that opened its debt, or money that repaid it. */
export const debtRecordKinds = ['opening', 'repayment'] as const;
export type DebtRecordKind = (typeof debtRecordKinds)[number];

/** The tables whose records are made of a transaction. */
export const linkTables = [
  'expenses',
  'incomes',
  'taxes',
  'commissions',
  'dividends',
  'transfers',
  'investments',
  'crypto_investments',
  'debt_records',
] as const;
export type LinkTable = (typeof linkTables)[number];

/** The status of a transaction: worked out from its records, apart from ignored. */
export const transactionStatuses = ['pending', 'approved', 'ignored'] as const;
export type TransactionStatus = (typeof transactionStatuses)[number];

/** Who took a transaction out of Pending: the user, or a rule with auto approval. */
export const approvalSources = ['manual', 'auto'] as const;
export type ApprovalSource = (typeof approvalSources)[number];

/**
 * What an approval did with a transaction: made its record or ignored it, answered a review of its category, kept it
 * as it is in answer to a review of the bank, or replaced its record by an option of such a review.
 */
export const approvalActions = ['made', 'category', 'kept', 'replaced'] as const;

/** Why an approved transaction is asked about again: Vacations fits it, or an import changed it. */
export const reviewReasons = ['vacation', 'bank'] as const;
export type ReviewReason = (typeof reviewReasons)[number];

/** What a classification rule does with a transaction it fits: makes a record of a table, or ignores it. */
export const ruleActions = ['create', 'ignore'] as const;
export type RuleAction = (typeof ruleActions)[number];

/** The tables a rule of `create` makes a record of. */
export const ruleTables = [
  'expenses',
  'incomes',
  'taxes',
  'commissions',
  'dividends',
  'transfers',
  'investments',
  'crypto_investments',
  'debts',
] as const;
export type RuleTable = (typeof ruleTables)[number];

/** The types of a transfer a rule gives: one between accounts, or a withdrawal or a deposit of cash. */
export const ruleTransferTypes = ['transfer', 'atm'] as const;
export type RuleTransferType = (typeof ruleTransferTypes)[number];

/** How sure a rule is: a Sure proposal is approved for a selection, a Suggestion only one by one. */
export const ruleLevels = ['sure', 'suggestion'] as const;
export type RuleLevel = (typeof ruleLevels)[number];

/** The values of a transaction a condition of a rule reads. */
export const ruleFields = [
  'description',
  'counterparty',
  'counterparty_account',
  'bank_category',
  'transaction_type',
  'direction',
  'bank_status',
  'reference',
  'transaction_id',
  'variable_symbol',
  'constant_symbol',
  'specific_symbol',
  'commission_type',
  'commission_description',
  'external_commission',
  'asset',
  'amount',
  'bank_original_amount',
  'exchange_rate',
  'balance_after',
  'commission',
  'counterparty_amount',
  'quantity',
  'price',
  'institution',
  'account',
  'currency',
  'bank_original_currency',
  'commission_currency',
  'counterparty_currency',
  'date',
] as const;
export type RuleField = (typeof ruleFields)[number];

/** How a condition of a rule compares the value of a transaction with its own values. */
export const ruleOperators = [
  'is',
  'is not',
  'contains',
  'does not contain',
  'starts with',
  'ends with',
  'is one of',
  'is not one of',
  'is empty',
  'is not empty',
  'contains one of',
  'does not contain any of',
  'does not start with',
  'starts with one of',
  'does not start with any of',
  'does not end with',
  'ends with one of',
  'does not end with any of',
  'equals',
  'does not equal',
  'greater than',
  'less than',
  'between',
  'is less or equal',
  'is greater or equal',
  'is not between',
  'before',
  'after',
] as const;
export type RuleOperator = (typeof ruleOperators)[number];

/**
 * What a rule is: `custom`, a rule of the user, or one of the built-in rules, whose result is fixed and which find
 * another transaction: the opposite side of a transfer, the opposite side of a transfer of cash, the refund of a
 * purchase, the commission of an operation, and the tax withheld from an income; and `vacation`, which finds no
 * transaction and adds its category to the options of the rules of the user within its periods.
 */
export const ruleKinds = ['custom', 'transfer', 'cash', 'refund', 'commission', 'tax', 'vacation', 'debt'] as const;
export type RuleKind = (typeof ruleKinds)[number];

/** The kinds of the built-in rules. */
export const builtInRuleKinds = ['transfer', 'cash', 'refund', 'commission', 'tax', 'vacation', 'debt'] as const;
export type BuiltInRuleKind = (typeof builtInRuleKinds)[number];

/**
 * The level of a rule as it is listed: its own, `choice` for a rule of several results, or `match` for a built-in
 * rule, whose level is that of each match: Sure for an exact one, Suggestion for a close one.
 */
export const ruleListLevels = ['sure', 'suggestion', 'choice', 'match'] as const;
export type RuleListLevel = (typeof ruleListLevels)[number];

/**
 * The level of the proposal of a transaction: of its one result, `choice` for several results its rules agree on,
 * `conflict` for rules that do not agree, `unmatched` for none.
 */
export const proposalLevels = ['sure', 'suggestion', 'choice', 'conflict', 'unmatched'] as const;
export type ProposalLevel = (typeof proposalLevels)[number];
