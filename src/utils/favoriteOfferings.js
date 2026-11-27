// # 2026-11-16 | 상품 ID로 구분. 가격은 저장하지 않아 오래된 단가가 최신 가격처럼 보이지 않도록 함
import { GPU_MODELS } from './gpuModels.js';
import { offeringName } from './offeringName.js';
import { contractTermLabel } from './contractTerms.js';

export const favoriteOfferingsStorageKey = '5pus-favorite-offerings-v1';
export const favoriteOfferingKey = item => JSON.stringify([item.model, item.id]);
const types = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved', custom: 'Custom' };

export function favoriteOffering(model, provider, configuration) {
  return { id: configuration.id, model, providerId: provider.id || null, providerName: provider.name,
    name: configuration.name, gpu_count: configuration.gpu_count,
    memory_gb_per_gpu: configuration.memory_gb_per_gpu ?? null, billing_type: configuration.billing_type,
    contract_months: configuration.contract_months ?? null };
}

export function favoriteOfferingLabel(item) {
  return [item.providerName, offeringName(item.name, item.model), item.gpu_count == null ? null : `${item.gpu_count}장`,
    item.memory_gb_per_gpu == null ? null : `${item.memory_gb_per_gpu}GB/장`,
    types[item.billing_type], item.contract_months == null ? null : contractTermLabel(item.contract_months)].filter(Boolean).join(' · ');
}

// 회사 즐겨찾기는 어떤 상품을 의미하는지 알 수 없으므로 새 상품 저장소로 자동 변환하지 않음
export function parseFavoriteOfferings(raw) {
  try {
    const items = JSON.parse(raw || '[]');
    if (!Array.isArray(items)) return [];
    const seen = new Set();
    const text = value => typeof value === 'string' && value.trim();
    return items.filter(item => {
      if (!item || !text(item.id) || !GPU_MODELS.includes(item.model) || !text(item.providerName)
        || !(item.providerId === null || text(item.providerId))
        || !(item.name === null || typeof item.name === 'string')
        || !Number.isInteger(item.gpu_count) || item.gpu_count < 1
        || !(item.memory_gb_per_gpu === null || (Number.isFinite(item.memory_gb_per_gpu) && item.memory_gb_per_gpu >= 0))
        || !Object.hasOwn(types, item.billing_type)
        || !(item.contract_months === null || (Number.isInteger(item.contract_months) && item.contract_months > 0))) return false;
      const key = favoriteOfferingKey(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).map(item => favoriteOffering(item.model, { id: item.providerId, name: item.providerName }, item));
  } catch { return []; }
}

export function toggleFavoriteOffering(items, offering) {
  const key = favoriteOfferingKey(offering);
  return items.some(item => favoriteOfferingKey(item) === key)
    ? items.filter(item => favoriteOfferingKey(item) !== key) : [...items, offering];
}
