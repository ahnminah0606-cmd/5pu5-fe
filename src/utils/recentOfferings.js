import { favoriteOfferingKey, parseFavoriteOfferings } from './favoriteOfferings.js';

export const recentOfferingsLimit = 3;
export const recentOfferingsStorageKey = scope => `5pus-recent-offerings-v1:${encodeURIComponent(scope)}`;
// 식별 정보만 보관한다. 가격·재고는 화면에서 다시 조회한다.
export function parseRecentOfferings(raw) {
  return parseFavoriteOfferings(raw).slice(0, recentOfferingsLimit);
}
export function rememberOffering(items, item) {
  const valid = parseRecentOfferings(JSON.stringify([item]));
  if (!valid.length) return items;
  return [valid[0], ...items.filter(value => favoriteOfferingKey(value) !== favoriteOfferingKey(valid[0]))].slice(0, recentOfferingsLimit);
}
