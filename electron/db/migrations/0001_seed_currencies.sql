CREATE TABLE `currencies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`symbol` text NOT NULL,
	`default` integer DEFAULT false NOT NULL,
	`priority` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `currencies_code_unique` ON `currencies` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `currencies_name_unique` ON `currencies` (`name`);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('AED', 'UAE Dirham', 'AED', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('AFN', 'Afghani', 'AFN', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('ALL', 'Lek', 'ALL', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('AMD', 'Armenian Dram', 'AMD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('ANG', 'Netherlands Antillean Guilder', 'ANG', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('AOA', 'Kwanza', 'AOA', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('ARS', 'Argentine Peso', 'ARS', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('AUD', 'Australian Dollar', 'A$', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('AWG', 'Aruban Florin', 'AWG', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('AZN', 'Azerbaijan Manat', 'AZN', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BAM', 'Convertible Mark', 'BAM', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BBD', 'Barbados Dollar', 'BBD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BDT', 'Taka', 'BDT', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BGN', 'Bulgarian Lev', 'лв', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BHD', 'Bahraini Dinar', 'BHD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BIF', 'Burundi Franc', 'BIF', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BMD', 'Bermudian Dollar', 'BMD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BND', 'Brunei Dollar', 'BND', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BOB', 'Boliviano', 'BOB', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BOV', 'Mvdol', 'BOV', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BRL', 'Brazilian Real', 'R$', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BSD', 'Bahamian Dollar', 'BSD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BTN', 'Ngultrum', 'BTN', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BWP', 'Pula', 'BWP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BYN', 'Belarusian Ruble', 'BYN', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('BZD', 'Belize Dollar', 'BZD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CAD', 'Canadian Dollar', 'C$', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CDF', 'Congolese Franc', 'CDF', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CHE', 'WIR Euro', 'CHE', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CHF', 'Swiss Franc', 'Fr', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CHW', 'WIR Franc', 'CHW', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CLF', 'Unidad de Fomento', 'CLF', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CLP', 'Chilean Peso', 'CLP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CNY', 'Yuan Renminbi', '¥', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('COP', 'Colombian Peso', 'COP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('COU', 'Unidad de Valor Real', 'COU', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CRC', 'Costa Rican Colon', 'CRC', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CUC', 'Peso Convertible', 'CUC', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CUP', 'Cuban Peso', 'CUP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CVE', 'Cabo Verde Escudo', 'CVE', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('CZK', 'Czech Koruna', 'Kč', 1, 4);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('DJF', 'Djibouti Franc', 'DJF', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('DKK', 'Danish Krone', 'kr', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('DOP', 'Dominican Peso', 'DOP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('DZD', 'Algerian Dinar', 'DZD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('EGP', 'Egyptian Pound', 'EGP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('ERN', 'Nakfa', 'ERN', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('ETB', 'Ethiopian Birr', 'ETB', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('EUR', 'Euro', '€', 1, 1);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('FJD', 'Fiji Dollar', 'FJD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('FKP', 'Falkland Islands Pound', 'FKP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('GBP', 'Pound Sterling', '£', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('GEL', 'Lari', 'GEL', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('GHS', 'Ghana Cedi', 'GHS', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('GIP', 'Gibraltar Pound', 'GIP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('GMD', 'Dalasi', 'GMD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('GNF', 'Guinean Franc', 'GNF', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('GTQ', 'Quetzal', 'GTQ', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('GYD', 'Guyana Dollar', 'GYD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('HKD', 'Hong Kong Dollar', 'HK$', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('HNL', 'Lempira', 'HNL', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('HTG', 'Gourde', 'HTG', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('HUF', 'Forint', 'Ft', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('IDR', 'Rupiah', 'IDR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('ILS', 'New Israeli Sheqel', '₪', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('INR', 'Indian Rupee', '₹', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('IQD', 'Iraqi Dinar', 'IQD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('IRR', 'Iranian Rial', 'IRR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('ISK', 'Iceland Krona', 'ISK', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('JMD', 'Jamaican Dollar', 'JMD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('JOD', 'Jordanian Dinar', 'JOD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('JPY', 'Yen', '¥', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('KES', 'Kenyan Shilling', 'KES', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('KGS', 'Som', 'KGS', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('KHR', 'Riel', 'KHR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('KMF', 'Comorian Franc ', 'KMF', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('KPW', 'North Korean Won', 'KPW', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('KRW', 'Won', '₩', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('KWD', 'Kuwaiti Dinar', 'KWD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('KYD', 'Cayman Islands Dollar', 'KYD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('KZT', 'Tenge', 'KZT', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('LAK', 'Lao Kip', 'LAK', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('LBP', 'Lebanese Pound', 'LBP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('LKR', 'Sri Lanka Rupee', 'LKR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('LRD', 'Liberian Dollar', 'LRD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('LSL', 'Loti', 'LSL', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('LYD', 'Libyan Dinar', 'LYD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MAD', 'Moroccan Dirham', 'MAD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MDL', 'Moldovan Leu', 'MDL', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MGA', 'Malagasy Ariary', 'MGA', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MKD', 'Denar', 'MKD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MMK', 'Kyat', 'MMK', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MNT', 'Tugrik', 'MNT', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MOP', 'Pataca', 'MOP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MRU', 'Ouguiya', 'MRU', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MUR', 'Mauritius Rupee', 'MUR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MVR', 'Rufiyaa', 'MVR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MWK', 'Malawi Kwacha', 'MWK', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MXN', 'Mexican Peso', 'Mex$', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MXV', 'Mexican Unidad de Inversion (UDI)', 'MXV', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MYR', 'Malaysian Ringgit', 'MYR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('MZN', 'Mozambique Metical', 'MZN', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('NAD', 'Namibia Dollar', 'NAD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('NGN', 'Naira', 'NGN', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('NIO', 'Cordoba Oro', 'NIO', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('NOK', 'Norwegian Krone', 'kr', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('NPR', 'Nepalese Rupee', 'NPR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('NZD', 'New Zealand Dollar', 'NZ$', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('OMR', 'Rial Omani', 'OMR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('PAB', 'Balboa', 'PAB', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('PEN', 'Sol', 'PEN', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('PGK', 'Kina', 'PGK', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('PHP', 'Philippine Peso', 'PHP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('PKR', 'Pakistan Rupee', 'PKR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('PLN', 'Zloty', 'zł', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('PYG', 'Guarani', 'PYG', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('QAR', 'Qatari Rial', 'QAR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('RON', 'Romanian Leu', 'lei', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('RSD', 'Serbian Dinar', 'RSD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('RUB', 'Russian Ruble', '₽', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('RWF', 'Rwanda Franc', 'RWF', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SAR', 'Saudi Riyal', 'SAR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SBD', 'Solomon Islands Dollar', 'SBD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SCR', 'Seychelles Rupee', 'SCR', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SDG', 'Sudanese Pound', 'SDG', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SEK', 'Swedish Krona', 'kr', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SGD', 'Singapore Dollar', 'S$', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SHP', 'Saint Helena Pound', 'SHP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SLE', 'Leone', 'SLE', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SOS', 'Somali Shilling', 'SOS', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SRD', 'Surinam Dollar', 'SRD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SSP', 'South Sudanese Pound', 'SSP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('STN', 'Dobra', 'STN', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SVC', 'El Salvador Colon', 'SVC', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SYP', 'Syrian Pound', 'SYP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('SZL', 'Lilangeni', 'SZL', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('THB', 'Baht', '฿', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('TJS', 'Somoni', 'TJS', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('TMT', 'Turkmenistan New Manat', 'TMT', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('TND', 'Tunisian Dinar', 'TND', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('TOP', 'Pa’anga', 'TOP', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('TRY', 'Turkish Lira', '₺', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('TTD', 'Trinidad and Tobago Dollar', 'TTD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('TWD', 'New Taiwan Dollar', 'TWD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('TZS', 'Tanzanian Shilling', 'TZS', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('UAH', 'Ukrainian Hryvnia', '₴', 1, 3);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('UGX', 'Uganda Shilling', 'UGX', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('USD', 'US Dollar', '$', 1, 2);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('USN', 'US Dollar (Next day)', 'USN', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('UYI', 'Uruguay Peso en Unidades Indexadas (UI)', 'UYI', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('UYU', 'Peso Uruguayo', 'UYU', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('UYW', 'Unidad Previsional', 'UYW', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('UZS', 'Uzbekistan Sum', 'UZS', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('VED', 'Bolívar Digital', 'VED', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('VES', 'Bolívar Soberano', 'VES', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('VND', 'Dong', 'VND', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('VUV', 'Vatu', 'VUV', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('WST', 'Tala', 'WST', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('XAF', 'CFA Franc BEAC', 'XAF', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('XCD', 'East Caribbean Dollar', 'XCD', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('XOF', 'CFA Franc BCEAO', 'XOF', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('XPF', 'CFP Franc', 'XPF', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('YER', 'Yemeni Rial', 'YER', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('ZAR', 'Rand', 'R', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('ZMW', 'Zambian Kwacha', 'ZMW', 0, NULL);
--> statement-breakpoint
INSERT INTO `currencies` (`code`, `name`, `symbol`, `default`, `priority`) VALUES ('ZWG', 'Zimbabwe Gold', 'ZWG', 0, NULL);
