export const taxTypes = ['tax', 'social', 'medical', 'military', 'unknown'] as const;
export type TaxType = (typeof taxTypes)[number];

export const taxBases = ['incomes', 'investments', 'dividends', 'unknown'] as const;
export type TaxBase = (typeof taxBases)[number];

export const commissionTypes = ['atm', 'banking', 'broker', 'unknown'] as const;
export type CommissionType = (typeof commissionTypes)[number];

export const transferTypes = ['transfer', 'atm', 'fx'] as const;
export type TransferType = (typeof transferTypes)[number];

export const transferDirections = ['outgoing', 'incoming'] as const;
export type TransferDirection = (typeof transferDirections)[number];

export const institutionKinds = ['cash', 'bank', 'broker', 'exchange'] as const;
export type InstitutionKind = (typeof institutionKinds)[number];

export const accountStatuses = ['active', 'closed'] as const;
export type AccountStatus = (typeof accountStatuses)[number];

export const assetClasses = ['bonds', 'reit', 'commodities', 'equities'] as const;
export type AssetClass = (typeof assetClasses)[number];

export const stockStatuses = ['ok', 'unverified'] as const;
export type StockStatus = (typeof stockStatuses)[number];

export const origins = ['manual', 'fetched', 'imported', 'preloaded'] as const;
export type Origin = (typeof origins)[number];

export const rowOrders = ['auto', 'oldest-first', 'newest-first'] as const;
export type RowOrder = (typeof rowOrders)[number];

export const statementOperations = ['created', 'updated', 'changed'] as const;
export type StatementOperation = (typeof statementOperations)[number];

export const investmentOperations = ['buy', 'sell'] as const;
export type InvestmentOperation = (typeof investmentOperations)[number];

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

export const defaultCategoryIcon: CategoryIcon = 'tag';

export const debtDirections = ['lent', 'borrowed'] as const;
export type DebtDirection = (typeof debtDirections)[number];

export const debtRecordKinds = ['opening', 'repayment'] as const;
export type DebtRecordKind = (typeof debtRecordKinds)[number];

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

export const transactionStatuses = ['pending', 'approved', 'ignored'] as const;
export type TransactionStatus = (typeof transactionStatuses)[number];

export const approvalSources = ['manual', 'auto'] as const;
export type ApprovalSource = (typeof approvalSources)[number];

export const versionKinds = ['rules', 'statement_formats'] as const;
export type VersionKind = (typeof versionKinds)[number];

export const versionSources = ['edits', 'saved', 'import', 'restore', 'mcp'] as const;
export type VersionSource = (typeof versionSources)[number];
export type VersionChange = Exclude<VersionSource, 'edits' | 'saved'>;

export const approvalActions = ['made', 'category', 'kept', 'replaced'] as const;

export const reviewReasons = ['vacation', 'bank'] as const;
export type ReviewReason = (typeof reviewReasons)[number];

export const ruleActions = ['create', 'ignore'] as const;
export type RuleAction = (typeof ruleActions)[number];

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

export const ruleTransferTypes = ['transfer', 'atm'] as const;
export type RuleTransferType = (typeof ruleTransferTypes)[number];

export const ruleLevels = ['sure', 'suggestion'] as const;
export type RuleLevel = (typeof ruleLevels)[number];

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

export const ruleKinds = ['custom', 'transfer', 'cash', 'refund', 'commission', 'tax', 'vacation', 'debt'] as const;
export type RuleKind = (typeof ruleKinds)[number];

export const builtInRuleKinds = ['transfer', 'cash', 'refund', 'commission', 'tax', 'vacation', 'debt'] as const;
export type BuiltInRuleKind = (typeof builtInRuleKinds)[number];

export const ruleListLevels = ['sure', 'suggestion', 'choice', 'match'] as const;
export type RuleListLevel = (typeof ruleListLevels)[number];

export const proposalLevels = ['sure', 'suggestion', 'choice', 'conflict', 'unmatched'] as const;
export type ProposalLevel = (typeof proposalLevels)[number];

export const bankProviders = ['monobank', 'wise'] as const;
export type BankProvider = (typeof bankProviders)[number];

export const bankAccountKinds = ['account', 'jar', 'multi'] as const;
export type BankAccountKind = (typeof bankAccountKinds)[number];

export const bankProblemKinds = [
  'token-missing',
  'token-refused',
  'throttled',
  'offline',
  'unreachable',
  'bank-error',
  'unexpected-answer',
  'incomplete',
] as const;
export type BankProblemKind = (typeof bankProblemKinds)[number];
