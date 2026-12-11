// # 2026-11-11 | PRICE-005 응답만으로 모델별 초기값·유효 선택값 결정
import { createDefaultFilters } from './filterDefaults.js';
export function filtersFromMetadata(metadata, previous = {}) {
  const ranges = metadata.ranges;
  const billing = previous.billingType === 'all' || metadata.billing_types.some(item => item.code === previous.billingType)
    ? previous.billingType : metadata.billing_types[0]?.code || 'all';
  const terms = metadata.billing_types.find(item => item.code === billing)?.contract_months || [];
  const selection = (list, key, value) => list.some(item => item[key] === value) ? value : 'all';
  const range = (name, value) => {
    const bounds = ranges[name];
    if (!bounds) return null;
    // # 2026-11-13 | 이전 기본 경계를 사용자 지정으로 오인하지 않도록 새 서버 전체 범위로 복원
    const legacyKeys = { gpu_count: 'gpuCount', price: 'price', memory_gb: 'memory' };
    const old = previous.ranges?.[name];
    const defaults = old ? [old.min, old.max] : createDefaultFilters()[legacyKeys[name]];
    if (Array.isArray(value)) value = value.map((item, index) => item === defaults[index] ? [bounds.min, bounds.max][index] : item);
    return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)
      && value[0] >= bounds.min && value[1] <= bounds.max && value[0] <= value[1]
      ? value : [bounds.min, bounds.max];
  };
  return { ...(metadata.currency ? { currency:metadata.currency } : {}), billingType: billing, region: previous.region === 'overseas' || previous.region === 'KR' || /^[A-Z]{2}$/.test(previous.region || '') ? previous.region : selection(metadata.regions, 'code', previous.region),
    provider: selection(metadata.providers, 'id', previous.provider),
    contractMonths: billing === 'reserved' && terms.includes(Number(previous.contractMonths)) ? String(previous.contractMonths) : 'all',
    gpuCount: range('gpu_count', previous.gpuCount), price: range('price', previous.price), memory: range('memory_gb', previous.memory),
    ranges };
}
