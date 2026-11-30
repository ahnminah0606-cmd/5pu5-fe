// # 2026-11-24 | 회사당 한 선. 상품별 원본 관측을 날짜별로 모아 중앙값을 계산한다.
import { favoriteOfferingKey } from './favoriteOfferings.js';
export const comparisonCompanyKey = item => JSON.stringify([item.model, item.providerId || item.providerName]);
export const comparisonCompanies = items => [...new Map(items.map(item => [comparisonCompanyKey(item), item])).values()];
const palette = ['violet', 'rose', 'slate', 'brown', 'gold', 'red', 'lavender', 'wine'].map(name => `var(--comparison-${name})`);
export function assignComparisonColors(existing, companyKeys) {
  let result = existing;
  const used = new Set(Object.values(existing));
  for (const key of companyKeys) {
    if (result[key]) continue;
    if (result === existing) result = { ...existing };
    const color = palette.find(value => !used.has(value)) || palette[Object.keys(result).length % palette.length];
    result[key] = color;
    used.add(color);
  }
  return result;
}

export function toggleProviderComparison(current, offerings) {
  if (!offerings.length) return current;
  const company = comparisonCompanyKey(offerings[0]);
  if (current.some(item => comparisonCompanyKey(item) === company)) return current.filter(item => comparisonCompanyKey(item) !== company);
  return [...current, ...offerings];
}

const median = values => {
  const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
export function providerComparisonSeries(targets, results, currentOffers, query = {}, colors = {}) {
  const groups = new Map();
  for (const target of targets) {
    const key = comparisonCompanyKey(target);
    if (!groups.has(key)) groups.set(key, new Map());
    groups.get(key).set(favoriteOfferingKey({ model: target.model, id: target.offeringId }), target);
  }
  const series = [], current = [];
  for (const [company, group] of groups) {
    const items = [...group.values()], target = items[0];
    const selected = new Set(items.map(item => favoriteOfferingKey({ model: item.model, id: item.offeringId })));
    const prices = currentOffers.filter(item => selected.has(favoriteOfferingKey({ model: item.model, id: item.offeringId }))).map(item => item.price).filter(Number.isFinite);
    const offer = { id: `provider:${company}`, providerId: target.providerId, providerName: target.providerName,
      logo: target.logo, model: target.model, color: colors[company] || target.color, aggregate: 'provider', productName: '상품 가격 중앙값',
      billingType: query.billing_type || 'all', contractMonths: query.contract_months ?? null,
      sampleCount: prices.length, price: prices.length ? median(prices) : null };
    if (prices.length) current.push(offer);
    const responses = items.map(item => results.find(result => result.model === item.model && result.offeringId === item.offeringId));
    // 일부 상품 요청이 실패했을 때 나머지만으로 완전한 회사 중앙값처럼 그리지 않는다.
    if (responses.some(result => result?.status !== 'success')) continue;
    const dates = new Map();
    responses.forEach((result, index) => {
      for (const row of result.data.rows) {
        if (!Number.isFinite(row.median_price)) continue;
        if (!dates.has(row.date)) dates.set(row.date, new Map());
        dates.get(row.date).set(items[index].id, row.median_price);
      }
    });
    const rows = [...dates].sort(([a], [b]) => a.localeCompare(b)).map(([date, observations]) => {
      const values = [...observations.values()];
      return { date, median_price: median(values), min_price: Math.min(...values), max_price: Math.max(...values), provider_count: 1, offering_count: values.length };
    });
    if (rows.length) series.push({ id: offer.id, key: 'PROVIDER', label: offer.providerName, favorite: true, color: offer.color,
      offer, rows, snapshotDate: responses.map(result => result.data.snapshotDate).filter(Boolean).sort().at(-1) || null });
  }
  return { series, current };
}
