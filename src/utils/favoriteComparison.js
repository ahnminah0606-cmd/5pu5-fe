import { favoriteOfferingKey } from './favoriteOfferings.js';

export const comparisonProviderKey = item => item.providerId ? `id:${item.providerId}` : `name:${item.providerName.trim().toLowerCase()}`;
// 비교 선택은 즐겨찾기 저장과 별개다. 같은 사업자의 상품은 한 칸에서 교체한다.
export function toggleComparison(selected, item) {
  const key = favoriteOfferingKey(item);
  if (selected.some(value => favoriteOfferingKey(value) === key)) return { items: selected.filter(value => favoriteOfferingKey(value) !== key), message: '' };
  const index = selected.findIndex(value => comparisonProviderKey(value) === comparisonProviderKey(item));
  if (index >= 0) return { items: selected.map((value, position) => position === index ? item : value), message: `${item.providerName}의 비교 상품을 바꿨어요.` };
  if (selected.length >= 3) return { items: selected, message: '비교는 최대 3개 사업자까지 가능해요. 선택한 상품을 먼저 빼 주세요.' };
  return { items: [...selected, item], message: '' };
}
