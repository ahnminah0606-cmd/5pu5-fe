// # 2026-11-17 | 요약과 같은 확정 단가만 회사별로 묶는다. 순위 때문에 요약 통계를 재계산하지 않음
const validPrice = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function rankProviderOffers(offers, limit = 3) {
  const companies = new Map();
  for (const offer of offers) {
    if (!offer?.providerId || !offer.name?.trim() || !validPrice(offer.price)) continue;
    const previous = companies.get(offer.providerId);
    if (!previous || offer.price < previous.price) companies.set(offer.providerId, offer);
  }
  const sorted = [...companies.values()].sort((a, b) => a.price - b.price || a.providerId.localeCompare(b.providerId));
  let rank = 0;
  return sorted.slice(0, limit).map((offer, index) => {
    if (index === 0 || offer.price !== sorted[index - 1].price) rank = index + 1;
    return { ...offer, rank, tied: sorted.filter(item => item.price === offer.price).length > 1 };
  });
}

export function summaryProviderRankings(providers, query) {
  return rankProviderOffers(providers.flatMap(provider => (provider.configurations || []).flatMap(configuration => {
    // PRICE-003 시작가에는 범위·시작 가격도 있을 수 있어 대표 prices는 순위 근거로 쓰지 않는다.
    // PRICE-003은 DB의 VALID를 소문자 valid로 응답한다. 구버전 응답도 함께 허용한다.
    if (!['valid', 'VALID', 'confirmed'].includes(configuration.price_status)
      || configuration.billing_type !== query.billing_type
      || (query.billing_type === 'reserved' && query.contract_months != null && configuration.contract_months !== query.contract_months)) return [];
    return [{ providerId: provider.id, name: provider.name, logo: provider.logo, sourceUrl: provider.sourceUrl,
      offeringId: configuration.id, price: configuration.normalized_price_usd_per_gpu_hour }];
  })));
}

// 실제 이전 값이 없으면 동일(0%)로 만들지 않는다. 이전 0원의 비율은 계산할 수 없다.
export function priceChange(current, previous) {
  if (!validPrice(current) || !validPrice(previous)) return null;
  const amount = Number((current - previous).toFixed(10));
  return { direction: amount > 0 ? 'up' : amount < 0 ? 'down' : 'same', amount,
    percent: previous === 0 ? amount === 0 ? 0 : null : amount / previous * 100 };
}

export function nextProviderFrame(frame, count) {
  if (count < 2) return frame;
  return { index: (frame.index + 1) % count, previous: frame.index, sequence: frame.sequence + 1 };
}

export const providerRotationMs = 4000;
