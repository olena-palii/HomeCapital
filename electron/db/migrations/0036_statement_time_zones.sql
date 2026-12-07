CREATE TABLE `time_zones` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`name` text NOT NULL,
	`country_code` text,
	FOREIGN KEY (`country_code`) REFERENCES `countries`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `time_zones_name_unique` ON `time_zones` (`name`);--> statement-breakpoint
DROP INDEX `transactions_account_date`;--> statement-breakpoint
ALTER TABLE `transactions` ADD `bank_date` text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE `transactions` ADD `bank_time` text;--> statement-breakpoint
UPDATE `transactions` SET `bank_date` = `date`, `bank_time` = `time`;--> statement-breakpoint
CREATE INDEX `transactions_account_bank_date` ON `transactions` (`account_id`,`bank_date`);--> statement-breakpoint
ALTER TABLE `statement_formats` ADD `time_zone` text DEFAULT 'UTC' NOT NULL;--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('UTC', NULL, 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Abidjan', 'CI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Accra', 'GH', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Addis_Ababa', 'ET', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Algiers', 'DZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Asmara', 'ER', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Bamako', 'ML', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Bangui', 'CF', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Banjul', 'GM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Bissau', 'GW', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Blantyre', 'MW', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Brazzaville', 'CG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Bujumbura', 'BI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Cairo', 'EG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Casablanca', 'MA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Ceuta', 'ES', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Conakry', 'GN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Dakar', 'SN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Dar_es_Salaam', 'TZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Djibouti', 'DJ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Douala', 'CM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/El_Aaiun', 'EH', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Freetown', 'SL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Gaborone', 'BW', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Harare', 'ZW', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Johannesburg', 'ZA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Juba', 'SS', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Kampala', 'UG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Khartoum', 'SD', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Kigali', 'RW', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Kinshasa', 'CD', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Lagos', 'NG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Libreville', 'GA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Lome', 'TG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Luanda', 'AO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Lubumbashi', 'CD', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Lusaka', 'ZM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Malabo', 'GQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Maputo', 'MZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Maseru', 'LS', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Mbabane', 'SZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Mogadishu', 'SO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Monrovia', 'LR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Nairobi', 'KE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Ndjamena', 'TD', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Niamey', 'NE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Nouakchott', 'MR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Ouagadougou', 'BF', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Porto-Novo', 'BJ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Sao_Tome', 'ST', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Tripoli', 'LY', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Tunis', 'TN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Africa/Windhoek', 'NA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Adak', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Anchorage', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Anguilla', 'AI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Antigua', 'AG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Araguaina', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/Buenos_Aires', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/Catamarca', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/Cordoba', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/Jujuy', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/La_Rioja', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/Mendoza', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/Rio_Gallegos', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/Salta', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/San_Juan', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/San_Luis', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/Tucuman', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Argentina/Ushuaia', 'AR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Aruba', 'AW', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Asuncion', 'PY', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Atikokan', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Bahia', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Bahia_Banderas', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Barbados', 'BB', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Belem', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Belize', 'BZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Blanc-Sablon', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Boa_Vista', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Bogota', 'CO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Boise', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Cambridge_Bay', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Campo_Grande', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Cancun', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Caracas', 'VE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Cayenne', 'GF', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Cayman', 'KY', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Chicago', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Chihuahua', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Ciudad_Juarez', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Costa_Rica', 'CR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Coyhaique', 'CL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Creston', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Cuiaba', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Curacao', 'CW', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Danmarkshavn', 'GL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Dawson', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Dawson_Creek', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Denver', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Detroit', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Dominica', 'DM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Edmonton', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Eirunepe', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/El_Salvador', 'SV', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Fort_Nelson', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Fortaleza', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Glace_Bay', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Goose_Bay', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Grand_Turk', 'TC', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Grenada', 'GD', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Guadeloupe', 'GP', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Guatemala', 'GT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Guayaquil', 'EC', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Guyana', 'GY', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Halifax', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Havana', 'CU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Hermosillo', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Indiana/Indianapolis', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Indiana/Knox', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Indiana/Marengo', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Indiana/Petersburg', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Indiana/Tell_City', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Indiana/Vevay', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Indiana/Vincennes', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Indiana/Winamac', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Inuvik', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Iqaluit', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Jamaica', 'JM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Juneau', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Kentucky/Louisville', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Kentucky/Monticello', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Kralendijk', 'BQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/La_Paz', 'BO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Lima', 'PE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Los_Angeles', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Lower_Princes', 'SX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Maceio', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Managua', 'NI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Manaus', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Marigot', 'MF', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Martinique', 'MQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Matamoros', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Mazatlan', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Menominee', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Merida', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Metlakatla', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Mexico_City', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Miquelon', 'PM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Moncton', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Monterrey', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Montevideo', 'UY', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Montserrat', 'MS', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Nassau', 'BS', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/New_York', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Nome', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Noronha', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/North_Dakota/Beulah', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/North_Dakota/Center', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/North_Dakota/New_Salem', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Nuuk', 'GL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Ojinaga', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Panama', 'PA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Paramaribo', 'SR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Phoenix', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Port-au-Prince', 'HT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Port_of_Spain', 'TT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Porto_Velho', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Puerto_Rico', 'PR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Punta_Arenas', 'CL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Rankin_Inlet', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Recife', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Regina', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Resolute', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Rio_Branco', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Santarem', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Santiago', 'CL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Santo_Domingo', 'DO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Sao_Paulo', 'BR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Scoresbysund', 'GL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Sitka', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/St_Barthelemy', 'BL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/St_Johns', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/St_Kitts', 'KN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/St_Lucia', 'LC', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/St_Thomas', 'VI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/St_Vincent', 'VC', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Swift_Current', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Tegucigalpa', 'HN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Thule', 'GL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Tijuana', 'MX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Toronto', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Tortola', 'VG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Vancouver', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Whitehorse', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Winnipeg', 'CA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('America/Yakutat', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Antarctica/Casey', 'AQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Antarctica/Davis', 'AQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Antarctica/DumontDUrville', 'AQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Antarctica/Macquarie', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Antarctica/Mawson', 'AQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Antarctica/McMurdo', 'AQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Antarctica/Palmer', 'AQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Antarctica/Rothera', 'AQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Antarctica/Syowa', 'AQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Antarctica/Troll', 'AQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Antarctica/Vostok', 'AQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Arctic/Longyearbyen', 'SJ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Aden', 'YE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Almaty', 'KZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Amman', 'JO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Anadyr', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Aqtau', 'KZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Aqtobe', 'KZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Ashgabat', 'TM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Atyrau', 'KZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Baghdad', 'IQ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Bahrain', 'BH', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Baku', 'AZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Bangkok', 'TH', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Barnaul', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Beirut', 'LB', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Bishkek', 'KG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Brunei', 'BN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Chita', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Colombo', 'LK', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Damascus', 'SY', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Dhaka', 'BD', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Dili', 'TL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Dubai', 'AE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Dushanbe', 'TJ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Famagusta', 'CY', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Gaza', 'PS', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Hebron', 'PS', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Ho_Chi_Minh', 'VN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Hong_Kong', 'HK', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Hovd', 'MN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Irkutsk', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Jakarta', 'ID', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Jayapura', 'ID', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Jerusalem', 'IL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Kabul', 'AF', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Kamchatka', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Karachi', 'PK', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Kathmandu', 'NP', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Khandyga', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Kolkata', 'IN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Krasnoyarsk', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Kuala_Lumpur', 'MY', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Kuching', 'MY', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Kuwait', 'KW', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Macau', 'MO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Magadan', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Makassar', 'ID', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Manila', 'PH', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Muscat', 'OM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Nicosia', 'CY', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Novokuznetsk', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Novosibirsk', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Omsk', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Oral', 'KZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Phnom_Penh', 'KH', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Pontianak', 'ID', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Pyongyang', 'KP', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Qatar', 'QA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Qostanay', 'KZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Qyzylorda', 'KZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Riyadh', 'SA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Sakhalin', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Samarkand', 'UZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Seoul', 'KR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Shanghai', 'CN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Singapore', 'SG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Srednekolymsk', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Taipei', 'TW', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Tashkent', 'UZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Tbilisi', 'GE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Tehran', 'IR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Thimphu', 'BT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Tokyo', 'JP', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Tomsk', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Ulaanbaatar', 'MN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Urumqi', 'CN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Ust-Nera', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Vientiane', 'LA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Vladivostok', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Yakutsk', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Yangon', 'MM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Yekaterinburg', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Asia/Yerevan', 'AM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Atlantic/Azores', 'PT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Atlantic/Bermuda', 'BM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Atlantic/Canary', 'ES', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Atlantic/Cape_Verde', 'CV', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Atlantic/Faroe', 'FO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Atlantic/Madeira', 'PT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Atlantic/Reykjavik', 'IS', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Atlantic/South_Georgia', 'GS', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Atlantic/St_Helena', 'SH', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Atlantic/Stanley', 'FK', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Australia/Adelaide', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Australia/Brisbane', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Australia/Broken_Hill', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Australia/Darwin', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Australia/Eucla', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Australia/Hobart', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Australia/Lindeman', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Australia/Lord_Howe', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Australia/Melbourne', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Australia/Perth', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Australia/Sydney', 'AU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Amsterdam', 'NL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Andorra', 'AD', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Astrakhan', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Athens', 'GR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Belgrade', 'RS', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Berlin', 'DE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Bratislava', 'SK', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Brussels', 'BE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Bucharest', 'RO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Budapest', 'HU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Busingen', 'DE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Chisinau', 'MD', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Copenhagen', 'DK', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Dublin', 'IE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Gibraltar', 'GI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Guernsey', 'GG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Helsinki', 'FI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Isle_of_Man', 'IM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Istanbul', 'TR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Jersey', 'JE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Kaliningrad', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Kirov', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Kyiv', 'UA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Lisbon', 'PT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Ljubljana', 'SI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/London', 'GB', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Luxembourg', 'LU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Madrid', 'ES', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Malta', 'MT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Mariehamn', 'AX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Minsk', 'BY', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Monaco', 'MC', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Moscow', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Oslo', 'NO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Paris', 'FR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Podgorica', 'ME', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Prague', 'CZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Riga', 'LV', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Rome', 'IT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Samara', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/San_Marino', 'SM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Sarajevo', 'BA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Saratov', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Simferopol', 'UA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Skopje', 'MK', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Sofia', 'BG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Stockholm', 'SE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Tallinn', 'EE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Tirane', 'AL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Ulyanovsk', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Vaduz', 'LI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Vatican', 'VA', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Vienna', 'AT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Vilnius', 'LT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Volgograd', 'RU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Warsaw', 'PL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Zagreb', 'HR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Europe/Zurich', 'CH', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Indian/Antananarivo', 'MG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Indian/Chagos', 'IO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Indian/Christmas', 'CX', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Indian/Cocos', 'CC', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Indian/Comoro', 'KM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Indian/Kerguelen', 'TF', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Indian/Mahe', 'SC', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Indian/Maldives', 'MV', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Indian/Mauritius', 'MU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Indian/Mayotte', 'YT', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Indian/Reunion', 'RE', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Apia', 'WS', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Auckland', 'NZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Bougainville', 'PG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Chatham', 'NZ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Chuuk', 'FM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Easter', 'CL', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Efate', 'VU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Fakaofo', 'TK', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Fiji', 'FJ', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Funafuti', 'TV', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Galapagos', 'EC', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Gambier', 'PF', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Guadalcanal', 'SB', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Guam', 'GU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Honolulu', 'US', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Kanton', 'KI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Kiritimati', 'KI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Kosrae', 'FM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Kwajalein', 'MH', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Majuro', 'MH', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Marquesas', 'PF', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Midway', 'UM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Nauru', 'NR', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Niue', 'NU', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Norfolk', 'NF', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Noumea', 'NC', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Pago_Pago', 'AS', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Palau', 'PW', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Pitcairn', 'PN', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Pohnpei', 'FM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Port_Moresby', 'PG', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Rarotonga', 'CK', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Saipan', 'MP', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Tahiti', 'PF', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Tarawa', 'KI', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Tongatapu', 'TO', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Wake', 'UM', 'preloaded');
--> statement-breakpoint
INSERT INTO `time_zones` (`name`, `country_code`, `origin`) VALUES ('Pacific/Wallis', 'WF', 'preloaded');
