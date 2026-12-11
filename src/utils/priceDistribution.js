import { configurationPrice } from './priceCurrency.js';
import { formatChartPrice } from './chartCurrency.js';
// # 2026-11-20 | PRICE-003의 상품 단가를 구간별로 셈. PRICE-001의 시장 통계는 재계산하지 않음
export function distributionPrices(providers, query, { demo = false } = {}) {
  const seen = new Set();
  const prices = [];
  const inRange = (value, min, max) => (min == null || value >= min) && (max == null || value <= max);
  for (const provider of providers || []) {
    if (query.provider && query.provider !== 'all' && provider.id !== query.provider) continue;
    for (const item of provider.configurations || []) {
      const price = configurationPrice(item);
      if (!item.id || seen.has(item.id) || !Number.isFinite(price) || price < 0
        || item.billing_type !== query.billing_type
        || (!demo && !['valid', 'VALID', 'confirmed'].includes(item.price_status))
        || (query.billing_type === 'reserved' && query.contract_months != null && item.contract_months !== query.contract_months)
        || !inRange(price, query.price_min, query.price_max)
        || !inRange(item.gpu_count, query.gpu_count_min, query.gpu_count_max)
        || ((query.memory_gb_min != null || query.memory_gb_max != null)
          && (!Number.isFinite(item.memory_gb_per_gpu) || !inRange(item.memory_gb_per_gpu, query.memory_gb_min, query.memory_gb_max)))) continue;
      seen.add(item.id);
      prices.push(price);
    }
  }
  return prices;
}

export function priceDistribution(prices) {
  const values = prices.filter(value => Number.isFinite(value) && value >= 0);
  if (!values.length) return [];
  const min = Math.min(...values), max = Math.max(...values);
  if (min === max) return [{ lower: min, upper: max, count: values.length, range: [min, max] }];
  const rawStep = (max - min) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].find(factor => factor * magnitude >= rawStep) * magnitude;
  const clean = value => Number(value.toPrecision(12));
  const start = clean(Math.floor(min / step) * step);
  const count = Math.max(1, Math.ceil(clean((max - start) / step)));
  const bins = Array.from({ length: count }, (_, index) => ({
    lower: clean(start + index * step), upper: clean(start + (index + 1) * step), count: 0, range: null,
  }));
  for (const value of values) {
    // 경계의 값은 오른쪽 구간에, 마지막 최댓값은 마지막 구간에 한 번만 포함한다.
    const index = Math.min(count - 1, Math.max(0, Math.floor(clean((value - start) / step))));
    const bin = bins[index];
    bin.count += 1;
    bin.range = bin.range ? [Math.min(bin.range[0], value), Math.max(bin.range[1], value)] : [value, value];
  }
  return bins;
}

export function distributionLabel(bin) {
  // 2026-12-11 | 국가 선택 시 단일 가격은 요약과 같은 소수 둘째 자리로 표시한다.
  if (bin.lower === bin.upper) return formatChartPrice(bin.lower, 'USD');
  const step = bin.upper - bin.lower;
  const digits = step > 0 ? Math.min(12, Math.max(0, Math.ceil(-Math.log10(step)) + 1)) : 12;
  const format = value => new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);
  return bin.lower === bin.upper ? `$${format(bin.lower)}` : `$${format(bin.lower)}–${format(bin.upper)}`;
}

// 데모 PRICE-003은 범위 조회를 하지 않으므로 선택한 구간의 목록만 기존 예시 구성에서 추린다.
export function demoDistributionProviders(providers, selection) {
  if (!selection) return providers;
  return providers.flatMap(provider => {
    const configurations = (provider.configurations || []).filter(item =>
      (selection.billingType === 'all' || item.billing_type === selection.billingType)
      && (item.billing_type !== 'reserved' || selection.contractMonths == null || item.contract_months === selection.contractMonths)
      && Number.isFinite(configurationPrice(item))
      && configurationPrice(item) >= selection.range[0]
      && configurationPrice(item) <= selection.range[1]);
    if (!configurations.length) return [];
    const prices = {};
    for (const item of configurations) {
      prices[item.billing_type] = Math.min(prices[item.billing_type] ?? Infinity, configurationPrice(item));
    }
    return [{ ...provider, configurations, prices }];
  });
}
