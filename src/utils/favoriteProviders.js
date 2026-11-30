// # 2026-11-16 | 현재 PRICE-003 응답에서 저장한 상품 ID만 선택. 회사 대표 가격도 선택 상품으로 재계산
import { favoriteOfferingKey } from './favoriteOfferings.js';

const statuses = [['in_stock', 'In stock'], ['preorder', 'Pre-order'], ['waitlist', 'Waitlist'], ['unknown', 'Not reported'], ['out_of_stock', 'Out of stock']];

export function favoriteProviderListings(providers, favorites, model, { billingType = 'all', hideUnknown = false } = {}) {
  const keys = new Set(favorites.filter(item => item.model === model).map(favoriteOfferingKey));
  return providers.flatMap(provider => {
    const configurations = (provider.configurations || []).filter(row => keys.has(favoriteOfferingKey({ model, id: row.id }))
      && (billingType === 'all' || row.billing_type === billingType)
      && (!hideUnknown || (row.availability && row.availability !== 'unknown')));
    if (!configurations.length) return [];
    const prices = {};
    for (const row of configurations) {
      const value = row.normalized_price_usd_per_gpu_hour;
      if (Number.isFinite(value)) prices[row.billing_type] = Number.isFinite(prices[row.billing_type]) ? Math.min(prices[row.billing_type], value) : value;
      else if (!Object.hasOwn(prices, row.billing_type) && value === null) prices[row.billing_type] = null;
    }
    const status = statuses.find(([code]) => configurations.some(row => (row.availability || 'unknown') === code))?.[1] || 'Not reported';
    return [{ ...provider, configurations, prices, status }];
  });
}
