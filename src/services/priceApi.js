// # 2026-11-09 | 가격 데이터 진입점. 데모/API 전환, 요청 취소·시간제한·응답 검증 담당
import { readApiResponse } from './apiResponse.js';
import { demoPrices } from './demoPrices.js';
import { getModelPriceSample, historiesByModel, providersByModel } from './modelData.js';
import { providerSourceUrls } from './providerSourceUrls.js';
import { getDemoConfigurations } from './demoConfigurations.js';
import { createDefaultFilters } from '../utils/filterDefaults.js';

const resources = { summary: 'summary', history: 'history', providers: 'providers' };
const price = value => value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
const count = value => Number.isInteger(value) && value >= 0;
const safeUrl = value => {
  try { return ['https:', 'http:'].includes(new URL(value).protocol) ? value : null; } catch { return null; }
};
const invalid = () => { throw new Error('가격 데이터 형식을 확인할 수 없어요.'); };

// # 2026-11-09 | API 응답을 화면 전용 형식으로 변환. 가격 미공개는 null 유지
export function normalizePriceResponse(resource, data) {
  if (!data || typeof data !== 'object') return invalid();
  if (resource === 'summary') {
    const values = [data.min_price, data.median_price, data.max_price];
    if (!values.every(price) || data.unit !== 'USD/GPU-hour') return invalid();
    const complete = values.every(value => value !== null);
    if ((!complete && values.some(value => value !== null)) || (complete && !(values[0] <= values[1] && values[1] <= values[2]))) return invalid();
    return { min: values[0], median: values[1], max: values[2], unit: data.unit, empty: !complete };
  }
  if (resource === 'history') {
    if (data.unit !== 'USD/GPU-hour' || !Array.isArray(data.rows)) return invalid();
    const types = { on_demand: 'ON_DEMAND', spot: 'SPOT', reserved: 'RESERVATION' };
    const rows = data.rows.map(row => {
      if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number.isFinite(Date.parse(row.date)) || !types[row.billing_type]
        || ![row.min_price, row.median_price, row.max_price].every(price)
        || !count(row.provider_count) || !count(row.offering_count)
        || (row.billing_type === 'reserved' && ![12, 36].includes(row.contract_months))) return invalid();
      if (row.median_price === null) return null;
      if (row.min_price === null || row.max_price === null || row.min_price > row.median_price || row.median_price > row.max_price) return invalid();
      return { ...row, billing_type: types[row.billing_type], reservation_months: row.contract_months ?? null };
    }).filter(Boolean);
    const ids = rows.map(row => `${row.date}:${row.billing_type}:${row.reservation_months}`);
    if (new Set(ids).size !== ids.length) return invalid();
    return { rows, snapshotDate: data.snapshot_date || null };
  }
  if (resource === 'providers') {
    if (data.unit !== 'USD/GPU-hour' || !Array.isArray(data.providers)) return invalid();
    const statuses = { in_stock: 'In stock', out_of_stock: 'Out of stock', preorder: 'Pre-order', waitlist: 'Waitlist', unknown: 'Not reported' };
    const seen = new Set();
    return data.providers.map(row => {
      if (!row || typeof row.id !== 'string' || seen.has(row.id) || typeof row.name !== 'string' || !row.name.trim() || !row.prices || typeof row.prices !== 'object' || Array.isArray(row.prices)) return invalid();
      seen.add(row.id);
      for (const [type, value] of Object.entries(row.prices)) {
        if (!['on_demand', 'spot', 'reserved', 'custom'].includes(type) || !price(value)) return invalid();
      }
      const configurations = row.configurations ?? [];
      if (!Array.isArray(configurations)) return invalid();
      const configIds = new Set();
      configurations.forEach(config => {
        if (!config || typeof config.id !== 'string' || configIds.has(config.id) || typeof config.name !== 'string'
          || !Number.isInteger(config.gpu_count) || config.gpu_count < 1
          || !price(config.normalized_price_usd_per_gpu_hour) || !price(config.node_price_usd_per_hour)
          || !['on_demand', 'spot', 'reserved', 'custom'].includes(config.billing_type)
          || ![config.memory_gb_per_gpu, config.vcpu, config.ram_gb].every(value => value == null || (Number.isFinite(value) && value >= 0))) return invalid();
        configIds.add(config.id);
      });
      return { id: row.id, name: row.name, prices: row.prices, configurations,
        logo: safeUrl(row.logo_url), sourceUrl: safeUrl(row.source_url),
        checkedAt: row.fetched_at || null, status: statuses[row.availability] || 'Not reported' };
    });
  }
  return invalid();
}

// # 2026-11-09 | 데모는 기존 고정값을 반환. API 오류 시 대체값으로 사용하지 않음
function demoResponse(resource, query) {
  const model = query.gpu_model;
  if (resource === 'summary') {
    const sample = demoPrices[model] || getModelPriceSample(model);
    let offers = query.billing_type === sample.billingType ? sample.offers : (sample.billingOffers?.[query.billing_type] || []);
    if (query.billing_type === 'reserved') offers = offers.filter(row => row.contractMonths === Number(query.contract_months));
    const values = offers.map(row => row.price).sort((a, b) => a - b);
    const mid = Math.floor(values.length / 2);
    return { min: values[0] ?? null, median: values.length ? (values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2) : null,
      max: values.at(-1) ?? null, unit: 'USD/GPU-hour', empty: !values.length };
  }
  if (resource === 'history') return historiesByModel[model] || { rows: [] };
  return (providersByModel[model] || []).map(provider => {
    const official = providerSourceUrls[provider.name];
    return { ...provider, configurations: getDemoConfigurations(model, provider), sourceUrl: official && (model === 'B300' || !official.toLowerCase().includes('b300')) ? official : null };
  });
}

export function createPriceApi({ mode = 'demo', baseUrl = '', fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  return async function getPriceData(resource, query, { signal } = {}) {
    if (!resources[resource]) throw new Error('지원하지 않는 가격 조회예요.');
    if (mode === 'demo') return demoResponse(resource, query);
    if (mode !== 'api' || !baseUrl) throw new Error('가격 API 연결 설정을 확인해 주세요.');
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    signal?.addEventListener('abort', cancel, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    try {
      const params = new URLSearchParams();
      Object.entries(query).forEach(([key, value]) => { if (value !== null && value !== undefined) params.set(key, String(value)); });
      const response = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/${resources[resource]}?${params}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
      const data = await readApiResponse(response);
      // 공통 응답의 빈 배열은 정상 빈 조회. 가격 상세 필드는 별도 명세 확정 필요
      if (Array.isArray(data) && data.length === 0) {
        if (resource === 'providers') return [];
        if (resource === 'history') return { rows: [] };
      }
      return normalizePriceResponse(resource, data);
    } catch (error) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (timedOut) throw new Error('응답이 늦어지고 있어요. 다시 시도해 주세요.');
      if (error instanceof SyntaxError) throw new Error('가격 데이터 형식을 확인할 수 없어요.');
      if (error instanceof TypeError) throw new Error('가격 서버에 연결할 수 없어요.');
      throw error;
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
  };
}

export const getPriceData = createPriceApi({ mode: import.meta.env?.VITE_PRICE_DATA_MODE || 'demo', baseUrl: import.meta.env?.VITE_PRICE_API_BASE_URL || '' });

// # 2026-11-09 | 현재 상단 필터를 BE와 공유할 쿼리 이름으로 변환
export function priceFilterQuery(model, filters = {}) {
  // # 2026-11-11 | PRICE-001 FE-03: 기본 경계는 제한 없음. 변경한 쪽만 전송하며 H100 메모리 처리는 유지
  const defaults = createDefaultFilters();
  const changed = (key, index) => filters[key]?.[index] != null && filters[key][index] !== defaults[key][index]
    ? filters[key][index] : undefined;
  return { gpu_model: model, region: filters.region || 'all', provider: filters.provider || 'all',
    gpu_count_min: changed('gpuCount', 0), gpu_count_max: changed('gpuCount', 1),
    price_min: changed('price', 0), price_max: changed('price', 1),
    memory_gb_min: model === 'H100' ? Math.max(80, Math.min(94, filters.memory?.[0] ?? 80)) : null,
    memory_gb_max: model === 'H100' ? Math.max(80, Math.min(94, filters.memory?.[1] ?? 94)) : null };
}
