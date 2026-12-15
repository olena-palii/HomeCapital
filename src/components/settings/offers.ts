// The offers of the app the user may turn off (docs/design/user-interface.md 3.5), kept on the computer as the
// appearance is, not in the database.

/** The key of Offer a rule after New record in the storage of the page, kept after the app closes. */
const RULE_OFFER_KEY = 'offer-rule-after-new-record';

/**
 * Whether the toast of New record offers Make a rule.
 * @returns the setting chosen before; on when it was never chosen.
 */
export function offersRule(): boolean {
  return localStorage.getItem(RULE_OFFER_KEY) !== 'off';
}

/**
 * Keeps Offer a rule after New record for the next start of the app.
 * @param on - whether the toast of New record offers Make a rule.
 */
export function storeOffersRule(on: boolean): void {
  localStorage.setItem(RULE_OFFER_KEY, on ? 'on' : 'off');
}
