import { normalizeCostInput } from './costDraft.js';
export const costOpexKeys = { facility: 'facility_krw', network: 'network_krw', operations: 'operations_krw', usage: 'usage_krw', labor: 'labor_krw', license: 'software_license_krw', maintenance: 'maintenance_support_krw' };
export function costCalculateRequest(draft) {
  const parsed = normalizeCostInput(draft);
  const v = parsed.values;
  if (!parsed.valid) return { ...parsed, input: null };
  return { ...parsed, input: {
    gpu_model: v.model, gpu_count: v.gpuCount, unit_price_krw: v.purchasePrice, useful_life_months: v.lifetimeMonths,
    availability_rate: v.availability, paid_utilization_rate: v.utilization, target_margin_rate: v.margin,
    billing_hours: v.billingHours, fx_krw_per_usd: v.exchangeRate,
    monthly_opex: Object.fromEntries(Object.entries(costOpexKeys).filter(([key]) => key in v).map(([key, apiKey]) => [apiKey, v[key]])),
  } };
}
export function costCustomPrice(raw) {
  const value = Number(raw);
  return /^\d{1,15}(?:\.\d{1,2})?$/.test(String(raw)) && Number.isFinite(value) && value > 0 && Number.isSafeInteger(Math.round(value * 100)) ? value : null;
}
export function costSaveRequest(input, { label, strategy = 'balanced', customPrice = '', bill = null } = {}) {
  if (label !== undefined && (typeof label !== 'string' || label.length > 100 || label.includes('\0'))) throw new Error('기록 이름은 100자 이하로 입력해 주세요.');
  if (!['aggressive', 'balanced', 'premium', 'custom'].includes(strategy)) throw new Error('판매가 전략을 선택해 주세요.');
  const price = strategy === 'custom' ? costCustomPrice(customPrice) : null;
  if (strategy === 'custom' && price === null) throw new Error('직접 고른 판매가는 0보다 큰 원화 금액으로, 소수 둘째 자리까지 입력해 주세요.');
  return { ...input, ...(label === undefined ? {} : { label: label.trim() }), selected_strategy: strategy, ...(strategy === 'custom' ? { selected_price_krw: price } : {}), ...(bill ? { bill } : {}) };
}

// PATCH에는 입력 조건을 섞지 않고 실제로 달라진 결과 패널 필드만 보낸다.
export function costRecordPatch(record, changes) {
  const body = {};
  if (Object.hasOwn(changes, 'label') && changes.label !== record.label) body.label = changes.label;
  if (Object.hasOwn(changes, 'selected_strategy')) {
    const strategy = changes.selected_strategy;
    if (strategy === 'custom') {
      if (record.selected_strategy !== strategy || record.selected_price_krw !== changes.selected_price_krw) {
        body.selected_strategy = strategy; body.selected_price_krw = changes.selected_price_krw;
      }
    } else if (record.selected_strategy !== strategy) body.selected_strategy = strategy;
  }
  return body;
}
