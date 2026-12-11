// 2026-12-08 | AI 화면 동작을 기존 FE 상태 형식으로 바꾸는 순수 함수. React 상태 변경은 호출한 쪽(App, 원가 화면)이 한다.
import { createDefaultFilters } from './filterDefaults.js';
import { costFieldKeys, invoiceFieldKeys } from './workspaceContract.js';

const fail = message => { throw Object.assign(new Error(message), { code: 'WORKSPACE_ACTION_FAILED' }); };
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

// 요청 범위를 메타데이터 범위와 겹치는 부분으로 줄인다. 겹치지 않으면 결과가 없으므로 실패.
function clampRange(value, bounds, label) {
  if (!value) return undefined;
  if (!bounds) fail(`이 GPU는 ${label} 조건을 지원하지 않아요.`);
  const low = Math.max(value[0], bounds.min), high = Math.min(value[1], bounds.max);
  if (low > high) fail(`${label} 범위가 현재 조회 가능한 범위(${bounds.min}~${bounds.max})와 겹치지 않아요.`);
  return [low, high];
}

// apply_filters → applyGpuFilters(model, filters)에 넘길 값.
// metadata는 대상 GPU·현재 표시 통화의 PRICE-005 응답(normalizePriceResponse('filters')).
export function resolveFilterChanges({ action, model, models = [], currentFilters = {}, metadata, currency = 'USD' }) {
  const { changes } = action;
  const targetModel = changes.model ?? model;
  if (!models.includes(targetModel)) fail(`${targetModel} 가격은 지금 화면에서 볼 수 없어요.`);
  if (!metadata || metadata.gpu_model?.toLowerCase() !== targetModel.toLowerCase()) fail('필터 선택지를 아직 불러오지 못했어요.');
  if (changes.price && action.price_currency !== currency) fail(`가격 범위가 ${action.price_currency || '통화 미지정'} 기준이라 현재 ${currency} 화면에 적용하지 않았어요.`);
  const previous = { ...createDefaultFilters(), ...currentFilters };
  const next = { billingType: previous.billingType, contractMonths: previous.contractMonths, region: previous.region, provider: previous.provider };
  const billingCodes = metadata.billing_types.map(item => item.code);
  if (changes.billingType !== undefined) {
    if (changes.billingType !== 'all' && !billingCodes.includes(changes.billingType)) fail('이 GPU에는 요청한 계약 방식 상품이 없어요.');
    next.billingType = changes.billingType;
    // 비약정 방식으로 바꾸면 약정 기간은 FE 기본값(전체)으로 되돌린다.
    if (changes.billingType !== 'reserved') next.contractMonths = 'all';
  }
  if (changes.contractMonths !== undefined) {
    if (changes.contractMonths === 'all') next.contractMonths = 'all';
    else {
      if (next.billingType !== 'reserved') fail('약정 기간은 약정(Reserved) 상품에서만 고를 수 있어요.');
      const terms = metadata.billing_types.find(item => item.code === 'reserved')?.contract_months || [];
      if (!terms.includes(changes.contractMonths)) fail(`${changes.contractMonths}개월 약정 상품이 없어요.`);
      next.contractMonths = String(changes.contractMonths);
    }
  }
  if (changes.provider !== undefined) {
    const provider = metadata.providers.find(item => same(item.id, changes.provider))
      || metadata.providers.find(item => same(item.name, changes.provider));
    if (!provider) fail(`${changes.provider} 사업자는 이 GPU 목록에 없어요.`);
    next.provider = provider.id;
  }
  if (changes.region !== undefined) {
    const region = ['overseas', '국외', '해외', '한국 제외'].some(value => same(value, changes.region)) ? { code: 'overseas' }
      : ['all', '전체', '전체 국가'].some(value => same(value, changes.region)) ? { code: 'all' }
      : ['KR', '국내', '한국'].some(value => same(value, changes.region)) ? { code: 'KR' }
      : metadata.regions.find(item => same(item.code, changes.region))
      || metadata.regions.find(item => item.label && same(item.label, changes.region));
    if (!region) fail(`${changes.region} 지역은 이 GPU 목록에 없어요.`);
    next.region = region.code;
  }
  const gpuCount = clampRange(changes.gpuCount, metadata.ranges.gpu_count, 'GPU 수량');
  const memory = clampRange(changes.memory, metadata.ranges.memory_gb, 'GPU 메모리');
  const price = clampRange(changes.price, metadata.ranges.price, '가격');
  if (gpuCount) next.gpuCount = gpuCount;
  if (memory) next.memory = memory;
  if (price) next.price = price;
  return { model: targetModel, filters: next };
}

// patch_cost → 원가 화면 초안. 바꾼 칸은 예시값 표시에서 빼고 실제 입력으로 만든다.
export function patchCostDraft(draft, presetKeys, changes) {
  const nextDraft = { ...draft };
  const nextPresets = new Set(presetKeys);
  for (const key of costFieldKeys) {
    if (!Object.hasOwn(changes, key)) continue;
    nextDraft[key] = key === 'model' ? changes.model : String(changes[key]);
    nextPresets.delete(key);
  }
  return { draft: nextDraft, presetKeys: nextPresets };
}

// compare_offerings: 요청 때 캡처한 상품으로 정확히 교체한다(2~3개, 요청 순서 유지).
export function comparisonFromSnapshot(refs, indices) {
  const items = indices.map(index => refs[index]);
  if (items.some(item => !item)) fail('비교할 상품을 요청 당시 목록에서 찾지 못했어요.');
  return items;
}

// prepare_invoice 계획을 청구서에서 읽은 값(readCostInvoice result.values)에 적용한다. 계획이 없으면 기존처럼 전부 쓴다.
// empty_only: 빈칸이거나 예시값인 칸만 채운다(직접 입력한 0은 지킨다). fields: 지정한 항목만.
export function invoiceValuesForPlan(values, plan, draft = {}, presetKeys = new Set()) {
  if (!plan) return values;
  const allowed = new Set(plan.fields?.length ? plan.fields : invoiceFieldKeys);
  return Object.fromEntries(Object.entries(values).filter(([key]) => allowed.has(key)
    && (plan.mode !== 'empty_only' || draft[key] === '' || draft[key] == null || presetKeys.has(key))));
}
