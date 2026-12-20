const RULE_OFFER_KEY = 'offer-rule-after-new-record';

export function offersRule(): boolean {
  return localStorage.getItem(RULE_OFFER_KEY) !== 'off';
}

export function storeOffersRule(on: boolean): void {
  localStorage.setItem(RULE_OFFER_KEY, on ? 'on' : 'off');
}
