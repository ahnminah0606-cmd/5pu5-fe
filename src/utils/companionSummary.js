// 가격 범위 숫자를 다른 통화에 그대로 보내면 대상 상품이 달라지므로 병기를 보류한다.
export function companionSummaryQuery(query) {
  if (query.price_min != null || query.price_max != null) return null;
  return { ...query, currency: query.currency === 'KRW' ? 'USD' : 'KRW' };
}
