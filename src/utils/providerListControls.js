import { configurationPrice } from './priceCurrency.js';
// Apply the same product boundaries to visible rows, counts, starting prices and exports.
export function configurationMatchesQuery(row, query) {
  const within = (value, min, max) => (min == null && max == null)
    || (Number.isFinite(value) && (min == null || value >= min) && (max == null || value <= max));
  return within(row.gpu_count, query.gpu_count_min, query.gpu_count_max)
    && within(configurationPrice(row), query.price_min, query.price_max)
    && within(row.memory_gb_per_gpu, query.memory_gb_min, query.memory_gb_max);
}
export function sortProviders(providers, order, priceFor) {
  return [...providers].sort((a, b) => {
    const byName = a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true });
    if (order === 'name') return byName;
    const first = priceFor(a), second = priceFor(b);
    if (!Number.isFinite(first)) return Number.isFinite(second) ? 1 : byName;
    if (!Number.isFinite(second)) return -1;
    return (order === 'price-desc' ? second - first : first - second) || byName;
  });
}
export function listFilterCount(filters, ranges) {
  return ['gpuCount', 'price', 'memory'].reduce((count, key) => {
    const bounds = ranges?.[{ gpuCount: 'gpu_count', price: 'price', memory: 'memory_gb' }[key]];
    return count + Number(Boolean(bounds && filters[key] && !(filters[key][0] === bounds.min && filters[key][1] === bounds.max) && (filters[key][0] !== (key === 'price' && filters.currency === 'KRW' ? Math.floor(bounds.min) : bounds.min) || filters[key][1] !== (key === 'price' && filters.currency === 'KRW' ? Math.ceil(bounds.max) : bounds.max))));
  }, Number(filters.contractMonths !== 'all' && filters.contractMonths != null));
}

export const isUnknownStock = row => !['in_stock', 'out_of_stock', 'preorder', 'waitlist'].includes(row.availability);
export function unknownStockCount(providers, query, billingType = 'all') {
  return providers.reduce((count, provider) => count + (provider.configurations || []).filter(row =>
    isUnknownStock(row) && (billingType === 'all' || row.billing_type === billingType)
    && configurationMatchesQuery(row, query)
    && (row.billing_type !== 'reserved' || query.contract_months == null || row.contract_months === query.contract_months)).length, 0);
}
