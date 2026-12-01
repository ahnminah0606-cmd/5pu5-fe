import { favoriteOfferingKey } from './favoriteOfferings.js';

// 상품(model + offering ID)별로 비교한다. 같은 상품은 중복 없이 선택·해제한다.
export function toggleComparison(selected, item) {
  const key = favoriteOfferingKey(item);
  if (selected.some(value => favoriteOfferingKey(value) === key)) return { items: selected.filter(value => favoriteOfferingKey(value) !== key), message: '' };
  if (selected.length >= 3) return { items: selected, message: '상품은 최대 3개까지 비교할 수 있어요. 선택한 상품을 먼저 빼 주세요.' };
  return { items: [...selected, item], message: '' };
}
