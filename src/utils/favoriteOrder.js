import { favoriteOfferingKey } from './favoriteOfferings.js';
export const favoriteOrderPrefix = '5pus-favorite-order-v1:';
export const favoriteOrderStorageKey = scope => `${favoriteOrderPrefix}${scope}`;
// 상품 데이터·인증 토큰은 저장하지 않는다. 표시 순서용 키만 계정별로 분리한다.
export function parseFavoriteOrder(raw) {
  try { const keys = JSON.parse(raw); return Array.isArray(keys) && keys.length <= 100 && keys.every(key => typeof key === 'string') ? [...new Set(keys)] : []; }
  catch { return []; }
}
export function orderFavorites(items, keys) {
  const byKey = new Map(items.map(item => [favoriteOfferingKey(item), item]));
  const known = keys.filter(key => byKey.has(key));
  const ranked = new Set(known);
  // 새 즐겨찾기는 맨 위, 기존 상품은 사용자가 정한 상대 순서를 유지한다.
  return [...items.filter(item => !ranked.has(favoriteOfferingKey(item))), ...known.map(key => byKey.get(key))];
}
export function moveFavoriteOrder(items, visibleKeys, source, target) {
  const visible = visibleKeys.filter(key => items.some(item => favoriteOfferingKey(item) === key));
  const from = visible.indexOf(source), to = visible.indexOf(target);
  if (from < 0 || to < 0 || from === to) return items;
  const moved = [...visible]; moved.splice(to, 0, ...moved.splice(from, 1));
  const byKey = new Map(items.map(item => [favoriteOfferingKey(item), item]));
  const visibleSet = new Set(visible); let index = 0;
  // 필터로 숨긴 상품의 자리는 유지하고 보이는 슬롯만 교환한다.
  return items.map(item => visibleSet.has(favoriteOfferingKey(item)) ? byKey.get(moved[index++]) : item);
}
