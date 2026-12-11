// 2026-12-08 | AI feat/85 화면 동작 계약 V3(app/schemas/workspace.py, dfbc877)를 FE에서 같은 규칙으로 맞춘다.
// 요청: view_context(protocol_version 3, 선택한 화면 상태), 응답: result.workspace(FE가 실행할 동작 묶음).
// 명세: AI docs/fe-workspace-handoff.md(요청 필드·SSE 예시), docs/workspace-actions.md(동작 규칙).
// 서버가 extra 필드·null·범위 밖 값을 거부하므로, 보내기 전에 여기서 빼거나 걸러 채팅 전체가 400으로 끝나지 않게 한다.

export const workspacePages = Object.freeze(['prices', 'favorites', 'picker', 'comparison', 'cost', 'quote', 'report']);
export const workspaceSectors = Object.freeze(['market', 'offers', 'trend', 'favorites', 'comparison', 'cost_inputs', 'cost_result', 'quote', 'report']);
export const workspaceCapabilities = Object.freeze(['navigate', 'apply_filters', 'compare_offerings', 'set_favorites', 'patch_cost', 'calculate_cost',
  'preview_document', 'open_draft', 'prepare_invoice', 'focus_offering', 'edit_quote_draft']);
export const workspaceProtocolVersion = 3;
export const workspaceGpuModels = Object.freeze(['B300', 'GB300 NVL72', 'VR200 NVL72', 'GB200 NVL72', 'H100', 'H200']);
export const workspaceBillingTypes = Object.freeze(['all', 'on_demand', 'reserved', 'spot', 'custom']);
export const workspaceCurrencies = Object.freeze(['USD', 'KRW']);
// 동작이 여는 화면. 서버 agent/workspace.py DESTINATIONS와 같다. navigate·preview_document는 page, open_draft는 초안이 정한다.
export const workspaceActionPage = Object.freeze({ focus_offering: 'prices', apply_filters: 'prices', compare_offerings: 'comparison',
  patch_cost: 'cost', calculate_cost: 'cost', prepare_invoice: 'cost', edit_quote_draft: 'quote' });
export const invoiceFieldKeys = Object.freeze(['facility', 'network', 'operations', 'usage', 'billingHours']);
export const maxWorkspaceOfferings = 50;
export const maxWorkspaceActions = 8;
// 서버 ViewContext.capabilities·followup_capabilities의 max_length와 같다.
export const maxWorkspaceCapabilities = 11;
export const maxSelectionLength = 3200;

const maxKey = 128;
const int32 = 2_147_483_647;
const monthlyKrwMax = 90_071_992_547_409.9;
const isKey = value => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxKey;
const isInt = value => Number.isInteger(value);
const isQuantity = value => isInt(value) && value > 0 && value <= int32;
const isAmount = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isRecordId = value => Number.isSafeInteger(value) && value > 0;
// 서버(pydantic) 문자열 길이는 코드 포인트 기준이다.
const codePoints = value => Array.from(value).length;
// pydantic multiple_of와 같은 판정. 부동소수 나머지 오차는 값 크기에 비례해 허용한다.
export function multipleOf(value, step) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  const scaled = value / step;
  return Math.abs(scaled - Math.round(scaled)) <= Math.max(1e-9, Math.abs(scaled) * 1e-12);
}

// 원가 입력 칸(FE costDraft 키와 같은 이름). 서버 CostFields의 제약을 옮겼다.
const percent = value => typeof value === 'number' && value > 0 && value <= 100 && multipleOf(value, 0.0001);
const monthlyKrw = value => typeof value === 'number' && value >= 0 && value <= monthlyKrwMax && multipleOf(value, 0.01);
export const costFieldRules = Object.freeze({
  model: value => workspaceGpuModels.includes(value),
  gpuCount: isQuantity,
  purchasePrice: value => typeof value === 'number' && value > 0 && value <= monthlyKrwMax && multipleOf(value, 0.01),
  lifetimeMonths: isQuantity,
  billingHours: value => typeof value === 'number' && value > 0 && value <= 744 && multipleOf(value, 0.01),
  availability: percent,
  utilization: percent,
  margin: value => typeof value === 'number' && value >= 0 && value < 100 && multipleOf(value, 0.0001),
  exchangeRate: value => typeof value === 'number' && value > 0 && value < 100000 && multipleOf(value, 0.0001),
  facility: monthlyKrw, network: monthlyKrw, operations: monthlyKrw, usage: monthlyKrw,
  labor: monthlyKrw, license: monthlyKrw, maintenance: monthlyKrw,
});
export const costFieldKeys = Object.freeze(Object.keys(costFieldRules));

const rangeOf = (value, item) => Array.isArray(value) && value.length === 2 && value.every(item) && value[0] <= value[1];
const filterRules = {
  model: value => workspaceGpuModels.includes(value),
  billingType: value => workspaceBillingTypes.includes(value),
  contractMonths: value => value === 'all' || isQuantity(value),
  provider: isKey,
  region: isKey,
  gpuCount: value => rangeOf(value, isQuantity),
  memory: value => rangeOf(value, isAmount),
  price: value => rangeOf(value, isAmount),
};

// 빈 패치는 쓰지 않는다. 값이 null인 칸은 서버가 "실수로 지우기"로 보고 거부하므로 칸 자체를 뺀다.
function sparse(source, rules) {
  const out = {};
  for (const [key, valid] of Object.entries(rules)) {
    const value = source?.[key];
    if (value === undefined || value === null || value === '') continue;
    if (!valid(value)) return null;
    out[key] = Array.isArray(value) ? [...value] : value;
  }
  return out;
}

const metadataRange = { gpuCount: 'gpu_count', memory: 'memory_gb', price: 'price' };
// 화면 필터(App 상태) → 서버 MarketFilters. 약정 개월은 reserved일 때만 보낸다(서버 검증과 같음).
// 범위(수량·메모리·가격)는 사용자가 좁힌 경우만 보낸다. 서버 전체 범위(filters.ranges)와 같거나
// 메타데이터를 아직 몰라 기본값과 구분할 수 없으면 뺀다.
export function marketFiltersForContext(filters = {}) {
  const out = {};
  for (const [key, valid] of Object.entries(filterRules)) {
    let value = filters[key];
    if (key === 'contractMonths' && value !== 'all' && value != null) value = Number(value);
    if (['provider', 'region'].includes(key) && value === 'all') continue;
    if (metadataRange[key]) {
      const bounds = filters.ranges?.[metadataRange[key]];
      if (!bounds || (Array.isArray(value) && value[0] <= bounds.min && value[1] >= bounds.max)) continue;
    }
    if (value === undefined || value === null || value === '' || !valid(value)) continue;
    out[key] = Array.isArray(value) ? [...value] : value;
  }
  if (isInt(out.contractMonths) && out.billingType !== 'reserved') delete out.contractMonths;
  if (out.contractMonths === 'all' && out.billingType !== 'reserved') delete out.contractMonths;
  return out;
}

// 원가 초안(문자열 입력) → 서버 CostFields. 빈칸·예시값(presetKeys)·아직 형식이 틀린 입력은 뺀다.
// 실제로 입력한 0원은 숫자 0으로 보낸다. 백분율은 화면 값 그대로(18% → 18) 보낸다.
export function costDraftForContext(draft = {}, { presetKeys = new Set(), model } = {}) {
  const out = {};
  const effectiveModel = workspaceGpuModels.includes(draft.model) ? draft.model : model;
  if (workspaceGpuModels.includes(effectiveModel)) out.model = effectiveModel;
  for (const key of costFieldKeys) {
    if (key === 'model' || presetKeys.has(key)) continue;
    const raw = draft[key];
    if (raw === '' || raw == null) continue;
    const text = String(raw).trim();
    if (!/^\d+(?:\.\d+)?$/.test(text)) continue;
    const value = Number(text);
    if (costFieldRules[key](value)) out[key] = value;
  }
  return out;
}

// 화면 상품 구성(PRICE-003 configurations 한 행)의 확정 USD 단가. 가격 상태가 valid일 때만(시작가·범위가·협의·미공개 제외).
export function fixedUsdGpuHour(configuration) {
  return configuration?.price_status === 'valid' && isAmount(configuration.normalized_price_usd_per_gpu_hour)
    ? configuration.normalized_price_usd_per_gpu_hour : null;
}

// 상품 한 행 → 서버 Offering. item은 favoriteOffering() 형식(id, model, providerId, providerName, gpu_count, billing_type, contract_months).
export function offeringForContext(item, { selected = false, favorite = false, fixedUsdGpuHour: fixed = null, region = null } = {}) {
  if (!item || !isKey(item.id) || !workspaceGpuModels.includes(item.model)) return null;
  const row = { id: item.id.trim(), model: item.model };
  const provider = item.providerId || item.providerName;
  if (isKey(provider)) row.provider = provider.trim();
  if (isQuantity(item.gpu_count)) row.gpu_count = item.gpu_count;
  if (workspaceBillingTypes.includes(item.billing_type) && item.billing_type !== 'all') row.billing_type = item.billing_type;
  if (isQuantity(item.contract_months)) row.contract_months = item.contract_months;
  if (isAmount(fixed)) row.fixed_usd_gpu_hour = fixed;
  if (isKey(region)) row.region = region.trim();
  row.selected = Boolean(selected);
  row.favorite = Boolean(favorite);
  return row;
}

// 문자열을 짧은 불투명 값으로. 같은 화면 상태면 같은 revision이 나와 응답 도착 전 변경 여부를 판단할 수 있다.
export function workspaceRevision(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `ws-${hash.toString(36)}-${text.length.toString(36)}`;
}

// 원가 계산 결과(BE /cost/calculate 응답과 그 입력) → 서버 CalculatedCost. 하나라도 없으면 보내지 않는다.
export function calculatedCostForContext(result, input) {
  const value = { cost_krw_gpu_hour: result?.cost_per_gpu_hour_krw, minimum_krw_gpu_hour: result?.recommended_price_krw,
    minimum_usd_gpu_hour: result?.recommended_price_usd, exchange_rate: input?.fx_krw_per_usd };
  return [value.cost_krw_gpu_hour, value.minimum_krw_gpu_hour, value.minimum_usd_gpu_hour].every(isAmount)
    && isAmount(value.exchange_rate) && value.exchange_rate > 0 ? value : null;
}

const calculatedCostKeys = ['cost_krw_gpu_hour', 'minimum_krw_gpu_hour', 'minimum_usd_gpu_hour', 'exchange_rate'];
const isCalculatedCost = value => onlyKeys(value, calculatedCostKeys)
  && calculatedCostKeys.every(key => isAmount(value[key])) && value.exchange_rate > 0;

// 견적 편집기에서 고른 품목 하나 → 서버 SelectedQuoteLine(AI docs/fe-workspace-handoff.md "열린 견적의 특정 품목 수정").
// 단가는 원/GPU·시간(소수 둘째 자리), 수량은 고객 주문 장수, 목표는 퍼센트다. 원가·목표는 알 때만 싣는다.
// 필수 값이 하나라도 틀리면 null(품목을 특정하지 않은 질문으로 보낸다). 서버는 틀린 값이 있으면 채팅 전체를 400으로 거절한다.
export function quoteLineForContext(line) {
  if (!line || !isKey(line.draft_id) || !isQuantity(line.line_no) || !workspaceGpuModels.includes(line.model)
    || !isQuantity(line.gpu_count) || line.gpu_count > 100000 || !isQuantity(line.contract_months) || line.contract_months > 120
    || !isAmount(line.unit_price_krw) || line.unit_price_krw <= 0 || line.unit_price_krw > 1e10 || !multipleOf(line.unit_price_krw, 0.01)) return null;
  const out = { draft_id: line.draft_id.trim(), line_no: line.line_no, model: line.model, gpu_count: line.gpu_count,
    contract_months: line.contract_months, unit_price_krw: line.unit_price_krw };
  if (isAmount(line.unit_cost_krw) && line.unit_cost_krw <= 1e10) out.unit_cost_krw = line.unit_cost_krw;
  if (isAmount(line.target_margin_percent) && line.target_margin_percent < 100) out.target_margin_percent = line.target_margin_percent;
  return out;
}

// 선택 영역 발췌 → 서버 ScreenSelection. 공백뿐이면 null, 길면 3,200자(코드 포인트)로 자른다.
export function selectionForContext(excerpt) {
  if (typeof excerpt !== 'string' || !excerpt.trim()) return null;
  const text = excerpt.trim();
  return { excerpt: codePoints(text) > maxSelectionLength ? Array.from(text).slice(0, maxSelectionLength).join('').trim() : text };
}

const capabilityList = (names, pageList) => [...new Set(names)].filter(name => workspaceCapabilities.includes(name)
  && (!workspaceActionPage[name] || pageList.includes(workspaceActionPage[name]))
  && (name !== 'preview_document' || pageList.includes('quote') || pageList.includes('report'))).slice(0, maxWorkspaceCapabilities);

// 선택한 화면 상태를 서버 ViewContext로 만든다. 실패하면 null(이번 질문은 화면 상태 없이 보낸다).
// offerings: { item, selected, favorite, fixedUsdGpuHour, region }[] 또는 item[]. 선택·표시 순서 그대로.
// refs[i]는 context.offerings[i]의 원래 FE 상품 객체다. 응답의 indices는 이 배열(+ resolved_offerings)로 해석한다.
// revision을 넘기면 그대로 쓴다(선택 영역 질문은 선택 전 전체 화면의 revision을 쓴다).
// listBillingType은 가격표 목록에 열린 계약 탭이다. 위쪽 필터(filters.billingType)와 달라도 된다.
export function buildViewContext({ page, sector = null, pages = [], capabilities = [], followupCapabilities = null, currency = 'USD', filters = {},
  listBillingType = null, offerings = [], offeringsTruncated = false, costDraft = null, hasCostResult = false, calculatedCost = null,
  costRecordId = null, comparisonHistory = [], selection = null, visibleSummary = '', quoteLine = null, account = null, revision = null } = {}) {
  const pageList = [...new Set(pages)].filter(value => workspacePages.includes(value)).slice(0, 7);
  if (!workspacePages.includes(page) || !pageList.includes(page)) return null;
  const pointed = workspaceSectors.includes(sector) ? sector : null;
  // selection은 sector가 있어야 하고, 이때 offerings는 실제 선택에 걸린 상품만 selected: true로 보낸다.
  const picked = pointed ? selectionForContext(selection?.excerpt ?? selection) : null;
  const rows = [], refs = [], seen = new Set();
  let truncated = Boolean(offeringsTruncated);
  for (const entry of offerings) {
    const item = entry?.item ?? entry;
    const info = entry?.item ? entry : {};
    const row = offeringForContext(item, picked ? { ...info, selected: true } : info);
    if (!row) continue;
    const key = JSON.stringify([row.model, row.id]);
    if (seen.has(key)) continue;
    if (rows.length >= maxWorkspaceOfferings) { truncated = true; break; }
    seen.add(key); rows.push(row); refs.push(item);
  }
  const draft = costDraft ? sparse(costDraft, costFieldRules) || {} : {};
  const calculated = hasCostResult && isCalculatedCost(calculatedCost) ? { ...calculatedCost } : null;
  const history = (Array.isArray(comparisonHistory) ? comparisonHistory : [])
    .filter(ids => Array.isArray(ids) && ids.length >= 2 && ids.length <= 3 && ids.every(isKey)).map(ids => ids.map(id => id.trim())).slice(-5);
  const summary = typeof visibleSummary === 'string' ? Array.from(visibleSummary.trim()).slice(0, maxSelectionLength).join('') : '';
  // 서버는 quote_line을 견적 화면에서만 받는다. 다른 화면이면 빼야 채팅 전체가 400으로 끝나지 않는다.
  const line = page === 'quote' ? quoteLineForContext(quoteLine) : null;
  const context = {
    protocol_version: workspaceProtocolVersion,
    page, ...(pointed ? { sector: pointed } : {}),
    capabilities: capabilityList(capabilities, pageList),
    ...(Array.isArray(followupCapabilities) ? { followup_capabilities: capabilityList(followupCapabilities, pageList) } : {}),
    pages: pageList,
    ...(picked ? { selection: picked } : {}),
    ...(truncated ? { offerings_truncated: true } : {}),
    offerings: rows,
    currency: workspaceCurrencies.includes(currency) ? currency : 'USD',
    filters: marketFiltersForContext(filters),
    // 2026-12-08 | AI feat/85 dfbc877. 가격 화면에서 탭을 알 때만 보낸다(전체 탭은 'all'). 모르면 빼야 AI가 "알 수 없음"으로 본다.
    // 이 필드를 모르는 AI 서버는 요청 전체를 400으로 거절한다.
    ...(page === 'prices' && workspaceBillingTypes.includes(listBillingType) ? { list_billing_type: listBillingType } : {}),
    cost_draft: draft,
    ...(isRecordId(costRecordId) ? { cost_record_id: costRecordId } : {}),
    has_cost_result: Boolean(hasCostResult),
    ...(calculated ? { calculated_cost: calculated } : {}),
    // 고른 품목의 폼 값도 화면 상태라 revision에 들어간다. 직접 고치면 늦게 온 편집 명령은 실행 전에 버려진다.
    ...(line ? { quote_line: line } : {}),
    ...(history.length ? { comparison_history: history } : {}),
    ...(summary ? { visible_summary: summary } : {}),
  };
  // 계정이 바뀌면 같은 화면이어도 다른 revision이 된다. 계정 값 자체는 보내지 않는다.
  // sector·selection·이번 턴 동작은 "어디를 가리켜 무엇을 허용했는지"라 화면 변경으로 보지 않는다.
  const { sector: _sector, selection: _selection, capabilities: _capabilities, followup_capabilities: _followup, ...state } = context;
  const token = isKey(revision) ? revision.trim() : workspaceRevision([account ?? null, state]);
  return { context: { revision: token, ...context }, refs };
}

const invalidBatch = reason => Object.assign(new Error(reason), { code: 'INVALID_WORKSPACE' });
// 객체이고 허용한 키만 있는지(서버 extra=forbid와 같은 검사). 빠진 키는 따로 검사한다.
function onlyKeys(value, allowed) {
  return value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(key => allowed.includes(key));
}
const indexList = (value, min, max, size, unique = true) => Array.isArray(value) && value.length >= min && value.length <= max
  && value.every(index => isInt(index) && index >= 0 && index < size) && (!unique || new Set(value).size === value.length);
const offeringKeys = ['id', 'model', 'provider', 'gpu_count', 'billing_type', 'contract_months', 'fixed_usd_gpu_hour', 'region', 'selected', 'favorite'];

// 서버가 목록 밖에서 찾아 덧붙인 상품(resolved_offerings) 한 행. 실행 전 FE가 BE 상품 상세와 다시 대조한다.
function parseOfferingRow(row) {
  if (!onlyKeys(row, offeringKeys) || !isKey(row.id) || !workspaceGpuModels.includes(row.model)) throw invalidBatch('추가 상품 정보를 확인할 수 없어요.');
  const checks = { provider: isKey, gpu_count: isQuantity, billing_type: value => workspaceBillingTypes.includes(value), contract_months: isQuantity,
    fixed_usd_gpu_hour: isAmount, region: isKey, selected: value => typeof value === 'boolean', favorite: value => typeof value === 'boolean' };
  const out = { id: row.id.trim(), model: row.model };
  for (const [key, valid] of Object.entries(checks)) {
    if (row[key] == null) continue;
    if (!valid(row[key])) throw invalidBatch('추가 상품 정보를 확인할 수 없어요.');
    out[key] = typeof row[key] === 'string' ? row[key].trim() : row[key];
  }
  return out;
}

// 보고서 표시용 시장 요약. 값은 그대로 두고 모양만 확인한다(없거나 모양이 다르면 버린다).
function parseMarketSummary(value) {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) return null;
  const counts = ['matched', 'failed_source_count'].every(key => isInt(value[key]) && value[key] >= 0);
  return counts && workspaceGpuModels.includes(value.model) ? { ...value } : null;
}

// 서버가 덧붙인 상품을 검사한다. 요청 당시 목록과 겹치면 인덱스가 모호해지므로 묶음 전체를 버린다.
function parseResolvedOfferings(value, context) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > maxWorkspaceOfferings) throw invalidBatch('추가 상품 정보를 확인할 수 없어요.');
  const rows = value.map(parseOfferingRow);
  const known = new Set(context.offerings.map(row => JSON.stringify([row.model, row.id])));
  for (const row of rows) {
    const key = JSON.stringify([row.model, row.id]);
    if (known.has(key)) throw invalidBatch('추가 상품이 기존 목록과 겹쳐요.');
    known.add(key);
  }
  return rows;
}

// preview_document의 선택 항목(기준 단가, 고객 조건, 계약 기간, 기준 상품, 가격 기준). 없는 항목은 결과에서 빠진다.
function parseDocumentOptions(action, size) {
  const out = {};
  const reference = action.reference_price;
  if (reference != null) {
    const change = reference.change_percent;
    if (!onlyKeys(reference, ['index', 'change_percent']) || !indexList([reference.index], 1, 1, size)
      || typeof change !== 'number' || !Number.isFinite(change) || change <= -100 || change > 100) throw invalidBatch('기준 단가를 확인할 수 없어요.');
    out.referencePrice = { index: reference.index, changePercent: change };
  }
  const terms = action.customer_terms;
  if (terms != null) {
    const note = typeof terms.note === 'string' ? terms.note.trim() : '';
    if (!onlyKeys(terms, ['gpu_count', 'unit_price_usd', 'note'])
      || !isInt(terms.gpu_count) || terms.gpu_count < 1 || terms.gpu_count > 100000
      || typeof terms.unit_price_usd !== 'number' || !Number.isFinite(terms.unit_price_usd)
      || terms.unit_price_usd <= 0 || terms.unit_price_usd > 1e15
      || !note || codePoints(note) > 1000) throw invalidBatch('고객 조건을 확인할 수 없어요.');
    out.customerTerms = { gpuCount: terms.gpu_count, unitPriceUsd: terms.unit_price_usd, note };
  }
  if (action.contract_months != null) {
    if (!isQuantity(action.contract_months)) throw invalidBatch('계약 기간을 확인할 수 없어요.');
    out.contractMonths = action.contract_months;
  }
  if (action.offering_index != null) {
    if (!indexList([action.offering_index], 1, 1, size)) throw invalidBatch('견적 기준 상품을 확인할 수 없어요.');
    out.offeringIndex = action.offering_index;
  }
  if (action.source === 'offering' && out.offeringIndex == null) throw invalidBatch('견적 기준 상품을 확인할 수 없어요.');
  if (action.price_basis != null) {
    if (!['cost_minimum', 'balanced', 'premium', 'aggressive'].includes(action.price_basis)) throw invalidBatch('견적 가격 기준을 확인할 수 없어요.');
    out.priceBasis = action.price_basis;
  }
  return out;
}

// 동작 종류별 검사표. 서버 WorkspaceAction 종류와 1:1이며, 결과는 FE에서 쓰는 이름(camelCase)으로 바꾼다.
// 각 함수는 (action, { context, size }) → 정리한 동작. 형식이 틀리면 invalidBatch를 던져 묶음 전체를 버린다.
// size는 인덱스로 가리킬 수 있는 상품 수(요청 당시 offerings + resolved_offerings)다.
const actionParsers = {
  navigate(action, { context }) {
    if (!onlyKeys(action, ['type', 'page']) || !context.pages.includes(action.page)) throw invalidBatch('열 수 없는 화면이에요.');
    return { type: 'navigate', page: action.page };
  },

  apply_filters(action) {
    if (!onlyKeys(action, ['type', 'changes', 'price_currency'])
      || !onlyKeys(action.changes, Object.keys(filterRules))) throw invalidBatch('필터 변경을 확인할 수 없어요.');
    const changes = sparse(action.changes, filterRules);
    if (!changes || !Object.keys(changes).length) throw invalidBatch('필터 변경을 확인할 수 없어요.');
    if (isInt(changes.contractMonths) && changes.billingType !== undefined && changes.billingType !== 'reserved') {
      throw invalidBatch('약정 기간은 약정 상품에만 쓸 수 있어요.');
    }
    const currency = action.price_currency;
    if (currency != null && !workspaceCurrencies.includes(currency)) throw invalidBatch('가격 통화를 확인할 수 없어요.');
    return { type: 'apply_filters', changes, ...(currency ? { price_currency: currency } : {}) };
  },

  // billed_hours: 상품별 월 과금 시간(indices와 같은 순서, 0~744).
  compare_offerings(action, { size }) {
    if (!onlyKeys(action, ['type', 'indices', 'billed_hours']) || !indexList(action.indices, 2, 3, size)) throw invalidBatch('비교할 상품을 확인할 수 없어요.');
    const hours = action.billed_hours;
    if (hours != null && (!Array.isArray(hours) || hours.length !== action.indices.length
      || !hours.every(value => isAmount(value) && value <= 744))) throw invalidBatch('상품별 사용 시간을 확인할 수 없어요.');
    return { type: 'compare_offerings', indices: [...action.indices], ...(hours ? { billedHours: [...hours] } : {}) };
  },

  focus_offering(action, { size }) {
    if (!onlyKeys(action, ['type', 'indices']) || !indexList(action.indices, 1, 1, size)) throw invalidBatch('열 상품을 확인할 수 없어요.');
    return { type: 'focus_offering', indices: [...action.indices] };
  },

  // 같은 상품이 두 번 와도 한 번만 바꾼다.
  set_favorites(action, { size }) {
    if (!onlyKeys(action, ['type', 'indices', 'favorite']) || !indexList(action.indices, 1, maxWorkspaceOfferings, size, false)
      || typeof action.favorite !== 'boolean') throw invalidBatch('즐겨찾기 변경을 확인할 수 없어요.');
    return { type: 'set_favorites', indices: [...new Set(action.indices)], favorite: action.favorite };
  },

  // basis_calculation_id: 저장된 원가 기록을 기준으로 불러온 뒤 changes만 고친다.
  patch_cost(action) {
    if (!onlyKeys(action, ['type', 'changes', 'basis_calculation_id'])
      || !onlyKeys(action.changes, costFieldKeys)) throw invalidBatch('원가 입력 변경을 확인할 수 없어요.');
    const changes = sparse(action.changes, costFieldRules);
    if (!changes) throw invalidBatch('원가 입력 변경을 확인할 수 없어요.');
    const basis = action.basis_calculation_id;
    if (basis != null && !isRecordId(basis)) throw invalidBatch('기준 원가 기록을 확인할 수 없어요.');
    // 저장 원가를 그대로 기준으로 쓰는 경우(바뀐 값 없음)만 빈 changes를 허용한다.
    if (!Object.keys(changes).length && basis == null) throw invalidBatch('원가 입력 변경을 확인할 수 없어요.');
    return { type: 'patch_cost', changes, ...(basis != null ? { basisCalculationId: basis } : {}) };
  },

  calculate_cost(action) {
    if (!onlyKeys(action, ['type'])) throw invalidBatch('원가 계산 요청을 확인할 수 없어요.');
    return { type: 'calculate_cost' };
  },

  // mode: empty_only(빈칸·예시값만) | replace(fields 항목 덮어쓰기). fields가 없으면 청구서 항목 전체.
  prepare_invoice(action) {
    const fields = action.fields;
    if (!onlyKeys(action, ['type', 'mode', 'fields']) || !['empty_only', 'replace'].includes(action.mode)
      || (fields != null && (!Array.isArray(fields) || fields.length < 1 || fields.length > 5
        || !fields.every(key => invoiceFieldKeys.includes(key))))) throw invalidBatch('청구서 적용 범위를 확인할 수 없어요.');
    return { type: 'prepare_invoice', mode: action.mode, ...(fields ? { fields: [...new Set(fields)] } : {}) };
  },

  open_draft(action) {
    if (!onlyKeys(action, ['type', 'draft_id']) || !isKey(action.draft_id)) throw invalidBatch('열 초안을 확인할 수 없어요.');
    return { type: 'open_draft', draftId: action.draft_id.trim() };
  },

  // 견적 품목 편집. draft_id·line_no가 있으면 열린 견적의 그 품목만, 없으면 새 미저장 견적 폼에 적용한다(둘은 함께만 온다).
  // 단가는 GPU 1장·시간 기준 원본 통화(KRW|USD) 그대로다. 실제 적용 가능 여부는 견적 화면 처리기가 판단한다.
  edit_quote_draft(action) {
    const allowed = ['type', 'draft_id', 'line_no', 'model', 'gpu_count', 'contract_months', 'unit_price'];
    const scoped = action.draft_id != null || action.line_no != null;
    if (!onlyKeys(action, allowed) || (scoped && (!isKey(action.draft_id) || !isQuantity(action.line_no)))) throw invalidBatch('고칠 견적 품목을 확인할 수 없어요.');
    const out = { type: 'edit_quote_draft' };
    if (scoped) Object.assign(out, { draftId: action.draft_id.trim(), lineNo: action.line_no });
    if (action.model != null) {
      if (!workspaceGpuModels.includes(action.model)) throw invalidBatch('견적 GPU 모델을 확인할 수 없어요.');
      out.model = action.model;
    }
    if (action.gpu_count != null) {
      if (!isQuantity(action.gpu_count) || action.gpu_count > 100000) throw invalidBatch('견적 GPU 수를 확인할 수 없어요.');
      out.gpuCount = action.gpu_count;
    }
    if (action.contract_months != null) {
      if (!isQuantity(action.contract_months) || action.contract_months > 120) throw invalidBatch('견적 기간을 확인할 수 없어요.');
      out.contractMonths = action.contract_months;
    }
    const price = action.unit_price;
    if (price != null) {
      if (!onlyKeys(price, ['amount', 'currency']) || !workspaceCurrencies.includes(price.currency)
        || !isAmount(price.amount) || price.amount <= 0 || price.amount > 1e15) throw invalidBatch('견적 단가를 확인할 수 없어요.');
      out.unitPrice = { amount: price.amount, currency: price.currency };
    }
    return out;
  },

  // 견적서·보고서 초안 미리보기. 해당 화면이 pages에 있을 때만 받는다(지금 FE는 광고하지 않음).
  preview_document(action, { context, size }) {
    const allowed = ['type', 'page', 'source', 'reference_price', 'customer_terms', 'contract_months', 'offering_index', 'price_basis'];
    if (!onlyKeys(action, allowed) || !['quote', 'report'].includes(action.page) || !context.pages.includes(action.page)
      || !['cost_result', 'comparison', 'cost_and_comparison', 'offering'].includes(action.source)) throw invalidBatch('미리볼 문서를 확인할 수 없어요.');
    return { type: 'preview_document', page: action.page, source: action.source, ...parseDocumentOptions(action, size) };
  },
};

// result.workspace 검사. 요청한 revision과 다르거나, 광고하지 않은 동작이거나, 인덱스가 범위 밖이면 묶음 전체를 버린다.
// 인덱스는 요청 당시 offerings 뒤에 resolved_offerings를 이어 붙인 목록 기준이다.
// 반환: { revision, actions, resolvedOfferings, marketSummary } 또는 null(동작 없는 답변).
export function parseWorkspaceBatch(raw, context) {
  if (raw == null) return null;
  if (!context) throw invalidBatch('화면 상태를 보내지 않은 질문에 화면 동작이 왔어요.');
  if (!onlyKeys(raw, ['revision', 'actions', 'resolved_offerings', 'market_summary'])
    || raw.revision !== context.revision) throw invalidBatch('요청 화면과 다른 화면 동작이에요.');
  const { actions } = raw;
  if (!Array.isArray(actions) || actions.length < 1 || actions.length > maxWorkspaceActions) throw invalidBatch('화면 동작 개수를 확인할 수 없어요.');
  const resolvedOfferings = parseResolvedOfferings(raw.resolved_offerings, context);
  const size = context.offerings.length + resolvedOfferings.length;
  const parsed = actions.map(action => {
    const parse = actionParsers[action?.type];
    if (!context.capabilities.includes(action?.type) || !parse) throw invalidBatch('지원하지 않는 화면 동작이에요.');
    return parse(action, { context, size });
  });
  return { revision: raw.revision, actions: parsed, resolvedOfferings, marketSummary: parseMarketSummary(raw.market_summary) };
}

const pageLabels = { prices: '가격 대시보드', comparison: '상품 비교', picker: '상품 선택', favorites: '즐겨찾기', cost: '원가 계산', quote: '견적서', report: '보고서' };
// 실행 단계 표시용 문구. AI workspace-result.j2와 같은 표현이다.
export function workspaceActionLabel(action) {
  if (action.type === 'navigate') return `${pageLabels[action.page]} 화면 열기`;
  if (action.type === 'apply_filters') return '가격 대시보드 필터 변경';
  if (action.type === 'compare_offerings') return `상품 ${action.indices.length}개 비교 화면 열기${action.billedHours ? ' · 사용 시간 적용' : ''}`;
  if (action.type === 'focus_offering') return '가격 대시보드에서 상품 상세 열기';
  if (action.type === 'prepare_invoice') return `다음 청구서에서 ${action.mode === 'empty_only' ? '빈칸만' : '지정 항목'} 채우기`;
  if (action.type === 'open_draft') return '이전 초안 다시 열기';
  if (action.type === 'set_favorites') return `상품 ${action.indices.length}개 즐겨찾기 ${action.favorite ? '추가' : '해제'}`;
  if (action.type === 'patch_cost') {
    const count = Object.keys(action.changes).length;
    return action.basisCalculationId ? `저장 원가 #${action.basisCalculationId} 기준으로 입력 ${count}개 변경` : `원가 계산 입력 ${count}개 변경`;
  }
  if (action.type === 'calculate_cost') return '현재 입력으로 원가 다시 계산';
  if (action.type === 'preview_document') return `${pageLabels[action.page]} 초안 미리보기`;
  if (action.type === 'edit_quote_draft') return action.lineNo ? `미저장 견적 초안 · 품목 ${action.lineNo} 수정` : '미저장 견적 초안 열기';
  return '화면 동작';
}
