import { priceCurrency } from '../utils/priceCurrency.js';
// # 2026-11-09 | 가격 데이터 진입점. 데모/API 전환, 요청 취소·시간제한·응답 검증 담당
import { localProviderLogo } from '../utils/providerLogo.js';
import { normalizeCollectionStatus } from '../utils/collectionStatus.js';
import { readApiResponse } from './apiResponse.js';
import { getPublicSettings } from './publicSettings.js';
import { getRuntimeConfig } from './runtimeConfig.js';
import { demoPrices } from './demoPrices.js';
import { getModelPriceSample, historiesByModel, providersByModel } from './modelData.js';
import { providerSourceUrls } from './providerSourceUrls.js';
import { getDemoConfigurations } from './demoConfigurations.js';
import { createDefaultFilters } from '../utils/filterDefaults.js';
import { GPU_MODELS } from '../utils/gpuModels.js';
import { selectedReservedTerm, validContractMonths } from '../utils/contractTerms.js';

const resources = { summary: 'summary', history: 'history', providers: 'providers', offering: 'offerings', filters: 'filters', models: 'models', changes: 'changes', publicationStatus: 'publication-status', collectionStatus: 'collection-status',
  // 2026-12-08 | BE #124 외부 주간 시장 추이, #123 통화 점검·환율 추이(환율은 /prices 밖 /fx 경로)
  marketHistory: 'market-history', currencyChecks: 'currency-checks', fxHistory: 'fx/usd-krw/history' };
// 가격 통화가 없거나 정해진 응답(요청에 currency를 붙이지 않고 화면 통화와 비교하지 않음)
// 2026-12-10 | 운영 BE는 과거 주간 이력도 USD/KRW를 계산해 제공한다.
export const currencylessPriceResources = Object.freeze(['models', 'collectionStatus', 'currencyChecks', 'fxHistory']);
// 서버가 모르는 쿼리를 400으로 거부하는 조회는 보낼 키만 고른다.
// 운영 계약에 없는 쿼리만 제거한다. 과거 이력도 요청 통화를 전달한다.
const allowedQuery = { currencyChecks: ['days'], fxHistory: ['days', 'tz'],
  marketHistory: ['currency', 'gpu_model', 'billing_type', 'contract_months', 'period_months', 'from', 'to'] };
const isoTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const isoDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
const nullableFinite = value => value === null || (typeof value === 'number' && Number.isFinite(value));
const price = value => value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
const count = value => Number.isInteger(value) && value >= 0;
const safeUrl = value => {
  try { return ['https:', 'http:'].includes(new URL(value).protocol) ? value : null; } catch { return null; }
};
const invalid = () => { throw new Error('가격 데이터 형식을 확인할 수 없어요.'); };

const changeCauses = ['provider', 'source_fx', 'provider_and_source_fx'];
const priceSourceKinds = ['current_official', 'previous_official', 'getdeploying', 'collected_source'];
function priceSource(value) {
  if (!value || typeof value !== 'object' || !priceSourceKinds.includes(value.kind) || !safeUrl(value.url)) return null;
  return { kind: value.kind, url: safeUrl(value.url), observation_id: typeof value.observation_id === 'string' ? value.observation_id : null,
    checked_at: isoTime(value.checked_at) ? value.checked_at : null };
}
// 공식 원문 근거. passage.url만 열 수 있는 주소로 거르고 나머지(위치·표 셀·후보 금액)는 원문 그대로 둔다.
function officialPrice(value) {
  if (!value || typeof value !== 'object') return null;
  return { observation_id: typeof value.observation_id === 'string' ? value.observation_id : null, historical: value.historical === true,
    passage: value.passage && typeof value.passage === 'object' ? { ...value.passage, url: safeUrl(value.passage.url) } : null,
    candidate: value.candidate && typeof value.candidate === 'object' ? { ...value.candidate } : null };
}
// 상품 상세 상단 출처 버튼(BE #115): 대표 가격 출처가 있으면 그 주소, 없으면 사업자 링크.
export function offeringSourceUrl(detail, provider) {
  return detail?.price_source?.url || provider?.sourceUrl || null;
}
// BE #123 GET /prices/currency-checks. 화면의 데이터 기준 카드용 통화 점검 목록.
function normalizeCurrencyChecks(data) {
  const rules = ['currency_unknown', 'original_flipped', 'fx_linked', 'country_currency_mismatch'];
  const currency = value => value === null || (typeof value === 'string' && /^[A-Z]{3}$/.test(value));
  if (!(data.checked_at === null || isoTime(data.checked_at)) || !Number.isInteger(data.days) || !count(data.warning_count) || !count(data.info_count)
    || !Array.isArray(data.items)) return invalid();
  const items = data.items.map(row => {
    if (!row || !rules.includes(row.rule) || !['warning', 'info'].includes(row.severity) || typeof row.provider?.id !== 'string' || typeof row.provider?.name !== 'string'
      || ![row.expected_currency, row.price_currency, row.billing_currency].every(currency) || !count(row.evidence_count)
      || !(row.last_seen_at === null || isoTime(row.last_seen_at)) || !nullableFinite(row.source_fx_pct ?? null) || typeof row.message !== 'string') return invalid();
    return { ...row, hq_country_code: row.hq_country_code ?? null, example_offering_id: row.example_offering_id ?? null, source_fx_pct: row.source_fx_pct ?? null };
  });
  if (items.filter(row => row.severity === 'warning').length !== data.warning_count || items.filter(row => row.severity === 'info').length !== data.info_count) return invalid();
  return { checked_at: data.checked_at, days: data.days, warning_count: data.warning_count, info_count: data.info_count, items };
}
// BE #123 GET /fx/usd-krw/history. 원화 가격을 채울 때 쓴 원/USD 환율(날짜 오름차순).
function normalizeFxHistory(data) {
  if (data.pair !== 'USD/KRW' || !Number.isInteger(data.days) || !['UTC', 'Asia/Seoul'].includes(data.tz) || !Array.isArray(data.points)) return invalid();
  const points = data.points.map(row => {
    if (!row || !isoDate(row.date) || typeof row.fx_krw_per_usd !== 'number' || !Number.isFinite(row.fx_krw_per_usd) || row.fx_krw_per_usd <= 0
      || !(row.base_date === null || isoDate(row.base_date)) || typeof row.source !== 'string' || typeof row.stale !== 'boolean'
      || !(row.fetched_at === null || isoTime(row.fetched_at))) return invalid();
    return { date: row.date, fx_krw_per_usd: row.fx_krw_per_usd, base_date: row.base_date, source: row.source, stale: row.stale, fetched_at: row.fetched_at };
  }).sort((a, b) => a.date.localeCompare(b.date));
  if (new Set(points.map(row => row.date)).size !== points.length) return invalid();
  return { pair: data.pair, days: data.days, tz: data.tz, points };
}

// # 2026-11-09 | API 응답을 화면 전용 형식으로 변환. 가격 미공개는 null 유지
export function normalizePriceResponse(resource, data) {
  if (resource === 'collectionStatus') return normalizeCollectionStatus(data);
  if (!data || typeof data !== 'object') return invalid();
  if (resource === 'currencyChecks') return normalizeCurrencyChecks(data);
  if (resource === 'fxHistory') return normalizeFxHistory(data);
  // # 2026-11-11 | PRICE-006은 data 자체가 배열. 모델 ID와 PRICE 요청용 이름을 구분
  if (resource === 'models') {
    if (!Array.isArray(data) || !data.every(row => row && typeof row.gpu_model_id === 'string' && row.gpu_model_id.trim()
      && GPU_MODELS.includes(row.model_name))
      || new Set(data.map(row => row.gpu_model_id)).size !== data.length
      || new Set(data.map(row => row.model_name)).size !== data.length) return invalid();
    return data.map(row => ({ gpu_model_id: row.gpu_model_id, model_name: row.model_name }));
  }
  priceCurrency(data);
  if (resource === 'filters') {
    const text = value => typeof value === 'string' && value.trim().length > 0;
    const list = (items, key, label, nullableLabel = false) => Array.isArray(items) && items.every(item => item && text(item[key])
      && (nullableLabel ? item[label] === null || typeof item[label] === 'string' : text(item[label])))
      && new Set(items.map(item => item[key])).size === items.length;
    if (!text(data.gpu_model) || !list(data.regions, 'code', 'label', true) || !list(data.providers, 'id', 'name')
      || !Array.isArray(data.billing_types) || !data.billing_types.every(item => item
        && ['on_demand', 'spot', 'reserved'].includes(item.code) && Array.isArray(item.contract_months)
        && item.contract_months.every(validContractMonths)
        && (item.code === 'reserved' || item.contract_months.length === 0))
      || new Set(data.billing_types.map(item => item.code)).size !== data.billing_types.length || !data.ranges) return invalid();
    for (const key of ['gpu_count', 'price', 'memory_gb']) {
      const bounds = data.ranges[key];
      if (bounds !== null && (!bounds || ![bounds.min, bounds.max].every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0)
        || bounds.min > bounds.max || (key === 'gpu_count' && (!Number.isInteger(bounds.min) || !Number.isInteger(bounds.max) || bounds.min < 1)))) return invalid();
    }
    return { ...data, empty: !data.providers.length && !data.regions.length && !data.billing_types.length
      && Object.values(data.ranges).every(value => value === null) };
  }
  if (resource === 'publicationStatus') {
    if (typeof data.gpu_model !== 'string' || !count(data.tracked_provider_count) || !count(data.published_provider_count)
      || data.published_provider_count > data.tracked_provider_count || !Array.isArray(data.providers)
      || data.providers.length !== data.tracked_provider_count) return invalid();
    const ids = new Set();
    const providers = data.providers.map(row => {
      if (!row || typeof row.id !== 'string' || ids.has(row.id) || typeof row.name !== 'string'
        || !['published','quote_only','not_published'].includes(row.status) || !price(row.first_price)) return invalid();
      ids.add(row.id);
      for (const key of ['first_published_at', 'last_checked_at']) if (row[key] != null && !Number.isFinite(Date.parse(row[key]))) return invalid();
      return { ...row, source_url: safeUrl(row.source_url) };
    });
    return { ...data, providers, currency: priceCurrency(data) };
  }
  // # 2026-11-11 | PRICE-004 확정 계약: 사양·가격만 검증. GPU 수량은 003에서 제공
  if (resource === 'offering') {
    if (typeof data.id !== 'string' || !data.id.trim() || (data.name !== null && typeof data.name !== 'string')
      || !['on_demand', 'spot', 'reserved', 'custom'].includes(data.billing_type)
      || ![data.normalized_price_usd_per_gpu_hour, data.node_price_usd_per_hour].every(price)
      || ![data.memory_gb_per_gpu, data.vcpu, data.ram_gb].every(value => value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0))
      || !(data.contract_months === null || validContractMonths(data.contract_months))
      || !['in_stock', 'out_of_stock', 'preorder', 'waitlist', 'unknown'].includes(data.availability)
      || !(data.listing_status == null || ['listed', 'delisted'].includes(data.listing_status))
      || !(data.fetched_at == null || (typeof data.fetched_at === 'string'
        && /^\d{4}-\d{2}-\d{2}T.*(?:Z|\+00:00)$/.test(data.fetched_at) && Number.isFinite(Date.parse(data.fetched_at))))) return invalid();
    if (data.currency === 'KRW' && (!Object.hasOwn(data, 'normalized_price_per_gpu_hour') || !Object.hasOwn(data, 'node_price_per_hour'))) return invalid();
    for (const key of ['normalized_price_per_gpu_hour','node_price_per_hour']) if (Object.hasOwn(data,key) && !price(data[key])) return invalid();
    return { ...(data.currency ? { currency:data.currency } : {}),
      ...(Object.hasOwn(data,'normalized_price_per_gpu_hour') ? { normalized_price_per_gpu_hour:data.normalized_price_per_gpu_hour, node_price_per_hour:data.node_price_per_hour } : {}),
      ...(data.price_check ? { price_check:{ ...data.price_check, source_url:safeUrl(data.price_check.source_url) } } : {}),
      ...(Array.isArray(data.evidence) ? { evidence:data.evidence.filter(row => row && typeof row.field === 'string').map(row => ({ ...row, source:row.source ? { ...row.source,url:safeUrl(row.source.url) } : null,
        ...(Object.hasOwn(row, 'official_price') ? { official_price:officialPrice(row.official_price) } : {}) })) } : {}),
      // 2026-12-08 | BE #115 대표 가격 출처. 모양이 다르거나 열 수 없는 주소면 생략(상단 출처 버튼은 사업자 링크로 돌아감)
      ...(priceSource(data.price_source) ? { price_source:priceSource(data.price_source) } : {}),
      ...(data.price_status != null ? { price_status: String(data.price_status).toLowerCase() === 'confirmed' ? 'valid' : String(data.price_status).toLowerCase() } : {}),
      id: data.id, name: data.name, billing_type: data.billing_type, contract_months: data.contract_months,
      memory_gb_per_gpu: data.memory_gb_per_gpu, vcpu: data.vcpu, ram_gb: data.ram_gb,
      normalized_price_usd_per_gpu_hour: data.normalized_price_usd_per_gpu_hour,
      node_price_usd_per_hour: data.node_price_usd_per_hour, availability: data.availability,
      listing_status: data.listing_status ?? null, fetched_at: data.fetched_at ?? null };
  }
  if (resource === 'summary') {
    const values = [data.min_price, data.median_price, data.max_price];
    const p25 = data.p25_price ?? null, p75 = data.p75_price ?? null;
    if (![p25, p75].every(price)) return invalid();
    if (!values.every(price) || !['USD/GPU-hour', 'KRW/GPU-hour'].includes(data.unit)) return invalid();
    const complete = values.every(value => value !== null);
    if ((!complete && values.some(value => value !== null)) || (complete && !(values[0] <= values[1] && values[1] <= values[2]))) return invalid();
    if (complete && (p25 !== null && (p25 < values[0] || p25 > values[1]) || p75 !== null && (p75 < values[1] || p75 > values[2]))) return invalid();
    if (!complete && (p25 !== null || p75 !== null)) return invalid();
    if (data.snapshot_date != null && !/^\d{4}-\d{2}-\d{2}$/.test(data.snapshot_date)) return invalid();
    for (const key of ['sample_count','provider_count']) if (data[key] != null && !count(data[key])) return invalid();
    if (data.previous != null && (!data.previous || ![data.previous.min_price,data.previous.median_price,data.previous.max_price].every(price)
      || !/^\d{4}-\d{2}-\d{2}$/.test(data.previous.snapshot_date))) return invalid();
    return { min: values[0], p25, median: values[1], p75, max: values[2], unit: data.unit, empty: !complete,
      ...Object.fromEntries(['currency','snapshot_date','previous','sample_count','provider_count'].filter(key => Object.hasOwn(data,key)).map(key => [key,data[key]])) };
  }
  // # 2026-11-13 | PRICE-007 서버 변경 이력만 사용. 0원 기준 변동률 null과 상품명 null을 보존
  if (resource === 'changes') {
    const text = value => typeof value === 'string' && value.trim().length > 0;
    const finite = value => typeof value === 'number' && Number.isFinite(value);
    if (!['USD/GPU-hour', 'KRW/GPU-hour'].includes(data.unit) || !Array.isArray(data.changes)) return invalid();
    const seen = new Set();
    for (const row of data.changes) {
      if (!row || !text(row.changed_at) || !Number.isFinite(Date.parse(row.changed_at))
        || !text(row.offering_id) || !(row.offering_name === null || typeof row.offering_name === 'string')
        || !text(row.provider?.id) || !text(row.provider?.name)
        || !['on_demand', 'spot', 'reserved'].includes(row.billing_type)
        || !(row.contract_months === null || validContractMonths(row.contract_months))
        // 2026-12-07 | BE dev 계약: 변경은 원래 통화로 판단하고, 요청 통화 칸이 빈 관측(원화 원본 사업자의 달러 등)은 금액과 change_amount가 null이다.
        || ![row.previous_price, row.current_price].every(price)
        || !(row.change_amount === null || finite(row.change_amount)) || !(row.change_pct === null || finite(row.change_pct))
        // 2026-12-08 | BE #123: 원래 통화 기준 원인과 세 몫. 없으면 이전 서버 응답이다.
        || !(row.cause === undefined || changeCauses.includes(row.cause))
        || !(row.original_currency == null || ['USD', 'KRW'].includes(row.original_currency))
        || !['previous_original_price', 'current_original_price'].every(key => row[key] === undefined || price(row[key]))
        || !['provider_effect', 'source_fx_effect', 'fx_effect', 'source_fx_pct'].every(key => row[key] === undefined || nullableFinite(row[key]))
        || !['previous_fx_krw_per_usd', 'current_fx_krw_per_usd'].every(key => row[key] == null || (finite(row[key]) && row[key] > 0))) return invalid();
      const key = JSON.stringify([row.offering_id, row.changed_at]);
      if (seen.has(key)) return invalid();
      seen.add(key);
    }
    if (data.cause !== undefined && !['provider', 'source_fx', 'all'].includes(data.cause)) return invalid();
    return { ...(data.currency ? { currency:data.currency } : {}), ...(data.cause ? { cause:data.cause } : {}), unit: data.unit, changes: [...data.changes].sort((a, b) => Date.parse(b.changed_at) - Date.parse(a.changed_at)) };
  }
  // 2026-12-08 | BE #124: 외부 데이터셋(GetDeploying 주간 집계). 우리 수집 추이와 표본이 달라 별도 선으로만 그리고 출처를 표기한다.
  // USD/KRW 값은 BE 응답 그대로 보존한다. 사업자 중앙값·표본 수는 null일 수 있다.
  if (resource === 'marketHistory') {
    if (!['USD/GPU-hour', 'KRW/GPU-hour'].includes(data.unit) || !['USD','KRW'].includes(priceCurrency(data)) || !Array.isArray(data.rows) || typeof data.gpu_model !== 'string'
      || ![data.earliest_date, data.latest_date].every(value => value === null || isoDate(value))) return invalid();
    const source = data.source;
    if (!source || typeof source.name !== 'string' || !source.name.trim() || typeof source.license !== 'string') return invalid();
    const types = { on_demand: 'ON_DEMAND', spot: 'SPOT', reserved: 'RESERVATION' };
    const amount = value => value !== null && price(value);
    const nullableCount = value => value === null || count(value);
    const rows = data.rows.map(row => {
      if (!row || !isoDate(row.date) || !types[row.billing_type]
        || ![row.min_price, row.median_price, row.max_price].every(amount) || !price(row.provider_median_price)
        || !nullableCount(row.provider_count) || !nullableCount(row.offering_count)
        || row.min_price > row.median_price || row.median_price > row.max_price
        || (row.contract_months !== null && (row.billing_type !== 'reserved' || !validContractMonths(row.contract_months)))) return invalid();
      return { ...row, billing_type: types[row.billing_type], reservation_months: row.contract_months ?? null };
    });
    const ids = rows.map(row => `${row.date}:${row.billing_type}:${row.reservation_months}`);
    if (new Set(ids).size !== ids.length) return invalid();
    return { gpu_model: data.gpu_model, unit: data.unit, currency: priceCurrency(data), earliest_date: data.earliest_date, latest_date: data.latest_date, rows,
      source: { source_id: source.source_id ?? null, name: source.name, license: source.license, license_url: safeUrl(source.license_url),
        dataset_url: safeUrl(source.dataset_url), note: typeof source.note === 'string' ? source.note : null } };
  }
  if (resource === 'history') {
    if (!['USD/GPU-hour', 'KRW/GPU-hour'].includes(data.unit) || !Array.isArray(data.rows)) return invalid();
    const types = { on_demand: 'ON_DEMAND', spot: 'SPOT', reserved: 'RESERVATION' };
    const rows = data.rows.map(row => {
      if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number.isFinite(Date.parse(row.date)) || !types[row.billing_type]
        || ![row.min_price, row.median_price, row.max_price].every(price)
        || !count(row.provider_count) || !count(row.offering_count)
        // # 2026-11-13 | PRICE-002: 약정기간 미확인(null)도 정상 이력이며 12/36개월로 추정하지 않음
        || (row.billing_type === 'reserved' && row.contract_months !== null && !validContractMonths(row.contract_months))) return invalid();
      if (row.median_price === null) return null;
      if (row.min_price === null || row.max_price === null || row.min_price > row.median_price || row.median_price > row.max_price) return invalid();
      return { ...row, billing_type: types[row.billing_type], reservation_months: row.contract_months ?? null };
    }).filter(Boolean);
    const ids = rows.map(row => `${row.date}:${row.billing_type}:${row.reservation_months}`);
    if (new Set(ids).size !== ids.length) return invalid();
    return { rows, snapshotDate: data.snapshot_date || null, ...(isoDate(data.earliest_date) ? { earliestDate: data.earliest_date } : {}), ...(data.currency ? { currency:data.currency } : {}) };
  }
  if (resource === 'providers') {
    if (!['USD/GPU-hour', 'KRW/GPU-hour'].includes(data.unit) || !Array.isArray(data.providers)) return invalid();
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
        // # 2026-11-13 | PRICE-003 상품명 null은 정상. 잘못된 숫자·객체 이름만 거부
        if (!config || typeof config.id !== 'string' || configIds.has(config.id) || (config.name !== null && typeof config.name !== 'string')
          || !Number.isInteger(config.gpu_count) || config.gpu_count < 1
          || !price(config.normalized_price_usd_per_gpu_hour) || !price(config.node_price_usd_per_hour)
          || !['on_demand', 'spot', 'reserved', 'custom'].includes(config.billing_type)
          // # 2026-11-13 | PRICE-003 미확인 약정(null) 유지. 잘못된 기간·재고로 상세가 오표시되지 않도록 검증
          || (config.contract_months != null && !validContractMonths(config.contract_months))
          || (config.availability !== undefined && !Object.hasOwn(statuses, config.availability))
          || ![config.memory_gb_per_gpu, config.vcpu, config.ram_gb].every(value => value == null || (Number.isFinite(value) && value >= 0))) return invalid();
        if (data.currency === 'KRW' && (!Object.hasOwn(config,'normalized_price_per_gpu_hour') || !Object.hasOwn(config,'node_price_per_hour'))) return invalid();
        for (const key of ['normalized_price_per_gpu_hour','node_price_per_hour']) if (Object.hasOwn(config,key) && !price(config[key])) return invalid();
        configIds.add(config.id);
      });
      return { id: row.id, name: row.name, prices: row.prices, ...(data.currency ? { currency:data.currency } : {}), configurations: data.currency ? configurations.map(config => ({ ...config,currency:data.currency })) : configurations,
        logo: safeUrl(row.logo_url) || localProviderLogo(row.id, row.name), sourceUrl: safeUrl(row.source_url),
        checkedAt: row.fetched_at || null, status: statuses[row.availability] || 'Not reported' };
    });
  }
  return invalid();
}

// # 2026-11-09 | 데모는 기존 고정값을 반환. API 오류 시 대체값으로 사용하지 않음
function demoResponse(resource, query) {
  // 2026-12-08 | 새 BE 조회도 데모에서는 관측을 만들지 않는다(빈 목록).
  if (resource === 'marketHistory') return { gpu_model: query.gpu_model, unit: `${query.currency || 'USD'}/GPU-hour`, currency: query.currency || 'USD',
    source: null, earliest_date: null, latest_date: null, rows: [] };
  if (resource === 'currencyChecks') return { checked_at: null, days: Number(query.days) || 7, warning_count: 0, info_count: 0, items: [] };
  if (resource === 'fxHistory') return { pair: 'USD/KRW', days: Number(query.days) || 90, tz: query.tz || 'UTC', points: [] };
  if (query.currency === 'KRW' && !['models','collectionStatus','publicationStatus'].includes(resource)) {
    const usd = demoResponse(resource, { ...query, currency:'USD' });
    if (resource === 'filters') return { ...usd,currency:'KRW',ranges:{ ...usd.ranges,price:null } };
    if (resource === 'summary') return { ...usd,currency:'KRW',unit:'KRW/GPU-hour',min:null,p25:null,median:null,p75:null,max:null,empty:true };
    if (resource === 'history') return { ...usd,currency:'KRW',rows:[] };
    if (resource === 'changes') return { currency:'KRW',unit:'KRW/GPU-hour',changes:[] };
    if (resource === 'providers') return usd.map(provider => ({ ...provider,currency:'KRW',prices:Object.fromEntries(Object.keys(provider.prices).map(key => [key,null])),
      configurations:provider.configurations.map(row => ({ ...row,currency:'KRW',normalized_price_per_gpu_hour:null,node_price_per_hour:null })) }));
  }
  if (resource === 'publicationStatus') {
    const providers = (providersByModel[query.gpu_model] || []).map(provider => {
      const prices = Object.values(provider.prices).filter(Number.isFinite);
      return { id:provider.id || provider.name,name:provider.name,status:prices.length ? 'published' : 'quote_only',first_price:null,first_published_at:null,last_checked_at:null,source_url:providerSourceUrls[provider.name] || null };
    });
    return { gpu_model:query.gpu_model,currency:query.currency || 'USD',tracked_provider_count:providers.length,published_provider_count:providers.filter(row => row.status === 'published').length,providers };
  }
  // # 2026-11-13 | 데모에서 실제 수집 성공 시각을 만들어내지 않음
  if (resource === 'collectionStatus') return { last_data_at: null, last_success_at: null, last_run_at: null, last_run_status: null, daily: [], sources: [] };
  // # 2026-11-13 | 관측 근거 없는 상품 변경 이력은 데모로 생성하지 않음
  if (resource === 'changes') return { unit: 'USD/GPU-hour', changes: [] };
  if (resource === 'models') return GPU_MODELS.map(name => ({ gpu_model_id: name.toLowerCase().replaceAll(' ', '-'), model_name: name }));
  const model = query.gpu_model;
  if (resource === 'filters') {
    const providers = providersByModel[model] || [];
    const configurations = providers.flatMap(provider => getDemoConfigurations(model, provider));
    const bounds = values => values.length ? { min: Math.min(...values), max: Math.max(...values) } : null;
    return normalizePriceResponse('filters', { gpu_model: model,
      // # 2026-11-13 | 데모도 국가 코드 형태로 통일. API 모드에서는 서버 regions 원문만 사용
      regions: providers.length ? [{ code: 'US', label: 'United States' }, { code: 'DE', label: 'Germany' }] : [],
      providers: providers.map(provider => ({ id: provider.id || provider.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), name: provider.name })).sort((a, b) => a.name.localeCompare(b.name)),
      billing_types: ['on_demand', 'spot', 'reserved'].filter(code => configurations.some(row => row.billing_type === code))
        .map(code => ({ code, contract_months: code === 'reserved' ? [12, 36] : [] })),
      ranges: { gpu_count: bounds(configurations.map(row => row.gpu_count)),
        price: bounds(configurations.map(row => row.normalized_price_usd_per_gpu_hour).filter(Number.isFinite)),
        memory_gb: model === 'H100' ? bounds(configurations.map(row => row.memory_gb_per_gpu).filter(Number.isFinite)) : null } });
  }
  if (resource === 'offering') {
    const configuration = (providersByModel[model] || []).flatMap(provider => getDemoConfigurations(model, provider))
      .find(row => row.id === query.offering_id);
    if (!configuration) throw new Error('상품 상세 정보를 찾을 수 없어요.');
    return normalizePriceResponse('offering', configuration);
  }
  if (resource === 'summary') {
    const sample = demoPrices[model] || getModelPriceSample(model);
    let offers = query.billing_type === sample.billingType ? sample.offers : (sample.billingOffers?.[query.billing_type] || []);
    if (query.billing_type === 'reserved') offers = offers.filter(row => row.contractMonths === Number(query.contract_months));
    const values = offers.map(row => row.price).sort((a, b) => a - b);
    const mid = Math.floor(values.length / 2);
    return { min: values[0] ?? null, median: values.length ? (values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2) : null,
      max: values.at(-1) ?? null, unit: 'USD/GPU-hour', empty: !values.length };
  }
  // 상품별 누적 관측은 데모에 없음. 시장 집계선을 상품 이력으로 복사하지 않는다.
  if (resource === 'history') return query.offering_id != null ? { rows: [], snapshotDate: null } : historiesByModel[model] || { rows: [] };
  const providers = (providersByModel[model] || []).map(provider => {
    const official = providerSourceUrls[provider.name];
    return { ...provider, configurations: getDemoConfigurations(model, provider), sourceUrl: official && (model === 'B300' || !official.toLowerCase().includes('b300')) ? official : null };
  });
  if (query.include_unknown_stock !== false) return providers;
  // 데모도 같은 토글 계약을 지킨다. 실제 API 모드의 가격·재고는 서버에서만 집계한다.
  const stocks = [['in_stock', 'In stock'], ['preorder', 'Pre-order'], ['waitlist', 'Waitlist'], ['out_of_stock', 'Out of stock']];
  return providers.flatMap(provider => {
    const configurations = provider.configurations.filter(row => stocks.some(([code]) => code === row.availability));
    if (!configurations.length) return [];
    const prices = {};
    for (const row of configurations) {
      const value = row.normalized_price_usd_per_gpu_hour;
      if (Number.isFinite(value)) prices[row.billing_type] = Number.isFinite(prices[row.billing_type]) ? Math.min(prices[row.billing_type], value) : value;
      else if (value === null && !Object.hasOwn(prices, row.billing_type)) prices[row.billing_type] = null;
    }
    return [{ ...provider, configurations, prices,
      status: stocks.find(([code]) => configurations.some(row => row.availability === code))[1] }];
  });
}

export function createPriceApi({ mode = 'demo', baseUrl = '', fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  return async function getPriceData(resource, query, { signal } = {}) {
    if (!resources[resource]) throw new Error('지원하지 않는 가격 조회예요.');
    if (resource === 'offering' && (typeof query.offering_id !== 'string' || !query.offering_id.trim())) throw new Error('상품 ID를 확인해 주세요.');
    if (resource === 'history' && query.offering_id != null && (typeof query.offering_id !== 'string' || !query.offering_id.trim())) throw new Error('상품 ID를 확인해 주세요.');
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
      if (resource === 'offering' && query.currency) params.set('currency', query.currency);
      const sent = resource === 'publicationStatus' ? {gpu_model:query.gpu_model,currency:query.currency}
        : allowedQuery[resource] ? Object.fromEntries(Object.entries(query).filter(([key]) => allowedQuery[resource].includes(key)))
        : resource === 'collectionStatus' ? Object.fromEntries(Object.entries(query).filter(([key]) => key !== 'currency'))
        : ['summary', 'history'].includes(resource) ? Object.fromEntries(Object.entries(query).filter(([key]) => key !== 'include_unknown_stock')) : query;
      if (!['offering', 'models'].includes(resource)) Object.entries(sent).forEach(([key, value]) => { if (value !== null && value !== undefined) params.set(key, String(value)); });
      const path = resource === 'offering' ? `offerings/${encodeURIComponent(query.offering_id)}` : resources[resource];
      // # 2026-11-13 | OPS-002는 /prices 하위가 아닌 /ops. 같은 API 서버와 개발 프록시 경로 유지
      const apiRoot = baseUrl.replace(/\/$/, '').replace(/\/prices$/, '');
      const endpoint = resource === 'collectionStatus' ? `${apiRoot}/ops/collection-status`
        : resource === 'fxHistory' ? `${apiRoot}/${path}` : `${baseUrl.replace(/\/$/, '')}/${path}`;
      const response = await fetchImpl(`${endpoint}${params.size ? `?${params}` : ''}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
      const data = await readApiResponse(response);
      // 공통 응답의 빈 배열은 정상 빈 조회. 가격 상세 필드는 별도 명세 확정 필요
      if (Array.isArray(data) && data.length === 0) {
        if (resource === 'providers') return [];
        if (resource === 'history') return { rows: [], snapshotDate: null };
      }
      if (!currencylessPriceResources.includes(resource) && query.currency && !Array.isArray(data) && priceCurrency(data) !== query.currency.toUpperCase()) throw new Error('요청한 통화의 가격 응답이 아니에요. 다시 시도해 주세요.');
      const result = normalizePriceResponse(resource, data);
      if (resource === 'filters' && result.gpu_model.toLowerCase() !== query.gpu_model.toLowerCase()) return invalid();
      if (resource === 'offering' && result.id !== query.offering_id) return invalid();
      // 상품 조건을 무시하는 구버전 서버의 시장 집계를 개별 상품 가격으로 표시하지 않는다.
      if (resource === 'history' && query.offering_id != null && result.rows.length
        && (!/^\d{4}-\d{2}-\d{2}$/.test(result.snapshotDate) || !Number.isFinite(Date.parse(result.snapshotDate))
          || result.rows.some(row => row.min_price !== row.median_price || row.max_price !== row.median_price
            || row.provider_count !== 1 || row.offering_count !== 1))) return invalid();
      return result;
    } catch (error) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (timedOut) throw new Error('응답이 늦어지고 있어요. 다시 시도해 주세요.');
      if (error instanceof SyntaxError) throw new Error('가격 데이터 형식을 확인할 수 없어요.');
      if (error instanceof TypeError) throw new Error('가격 서버에 연결할 수 없어요.');
      throw error;
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
  };
}

export const priceDataMode = getPublicSettings().priceDataMode;
export async function getPriceData(resource, query, options) {
  await getRuntimeConfig();
  const config = getPublicSettings();
  const getPrice = createPriceApi({ mode: config.priceDataMode, baseUrl: config.priceApiBaseUrl });
  return getPrice(resource, query, options);
}

// # 2026-11-09 | 현재 상단 필터를 BE와 공유할 쿼리 이름으로 변환
export function priceFilterQuery(model, filters = {}) {
  // # 2026-11-11 | PRICE-001 FE-03: 기본 경계는 제한 없음. 변경한 쪽만 전송하며 H100 메모리 처리는 유지
  const defaults = createDefaultFilters();
  const names = { gpuCount: 'gpu_count', price: 'price', memory: 'memory_gb' };
  const boundary = (key, index) => filters.ranges ? filters.ranges[names[key]]?.[index === 0 ? 'min' : 'max'] : defaults[key][index];
  const changed = (key, index) => (!filters.ranges || filters.ranges[names[key]] != null)
    && filters[key]?.[index] != null && filters[key][index] !== boundary(key, index)
    ? (key === 'price' && filters.currency === 'KRW' ? (index === 0 ? Math.floor(filters[key][index]) : Math.ceil(filters[key][index])) : filters[key][index]) : undefined;
  return { gpu_model: model, ...(filters.currency ? { currency:filters.currency } : {}), region: filters.region || 'all', provider: filters.provider || 'all',
    gpu_count_min: changed('gpuCount', 0), gpu_count_max: changed('gpuCount', 1),
    price_min: changed('price', 0), price_max: changed('price', 1),
    memory_gb_min: model === 'H100' ? (filters.ranges ? changed('memory', 0) : Math.max(80, Math.min(94, filters.memory?.[0] ?? 80))) : null,
    memory_gb_max: model === 'H100' ? (filters.ranges ? changed('memory', 1) : Math.max(80, Math.min(94, filters.memory?.[1] ?? 94))) : null };
}

// # 2026-11-11 | PRICE-003: 약정기간은 All/Reserved에서만 사용. 전체 기간은 생략
export function providerPriceQuery(model, filters = {}, billingType = 'all', hideUnknown = false) {
  const months = filters.contractOptions ? selectedReservedTerm(filters.contractOptions, filters.contractMonths) : Number(filters.contractMonths);
  return { ...priceFilterQuery(model, filters), billing_type: billingType,
    contract_months: ['all', 'reserved'].includes(billingType) && validContractMonths(months) ? months : null,
    include_unknown_stock: !hideUnknown };
}

// 과거 주간 이력의 모델·약정·기간 조건. 통화는 usePriceData가 별도로 전달한다.
// period_months는 서버 기준 1·3·6·12·24이고 생략하면 6개월이다. 약정 개월 수는 Reserved 행에만 걸린다.
export function marketHistoryQuery(model, { periodMonths = null, contractMonths = null } = {}) {
  return { gpu_model: model, billing_type: 'all', contract_months: validContractMonths(contractMonths) ? contractMonths : null,
    period_months: periodMonths };
}
