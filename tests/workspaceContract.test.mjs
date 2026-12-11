// 2026-12-08 | AI feat/85 V3 화면 상태(view_context)·화면 동작(result.workspace) 계약 검증. 서버 pydantic 규칙과 같은 판정을 FE에서 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildViewContext, calculatedCostForContext, costDraftForContext, marketFiltersForContext, parseWorkspaceBatch, quoteLineForContext, selectionForContext,
  workspaceActionLabel, workspaceCapabilities, workspaceProtocolVersion } from '../src/utils/workspaceContract.js';

const item = (id, extra = {}) => ({ id, model: 'B300', providerId: `p-${id}`, providerName: id, name: null, gpu_count: 8, memory_gb_per_gpu: 288,
  billing_type: 'on_demand', contract_months: null, ...extra });
const base = { page: 'prices', pages: ['prices', 'favorites', 'picker', 'comparison', 'cost', 'quote'], currency: 'USD',
  capabilities: ['navigate', 'apply_filters', 'compare_offerings', 'set_favorites', 'focus_offering', 'patch_cost', 'calculate_cost', 'prepare_invoice'],
  filters: { model: 'B300', billingType: 'on_demand', contractMonths: 'all', region: 'all', provider: 'all', gpuCount: [1, 72], price: [0, 50], memory: [0, 256] },
  offerings: [{ item: item('a'), selected: true, fixedUsdGpuHour: 5.515 }, { item: item('b'), favorite: true }] };

test('V3 화면 상태: protocol 3, 기본 필터 범위·전체 선택은 빼고 상품은 표시 순서와 refs를 맞춘다', () => {
  const { context, refs } = buildViewContext(base);
  assert.equal(context.protocol_version, workspaceProtocolVersion);
  assert.equal(context.protocol_version, 3);
  assert.deepEqual(context.filters, { model: 'B300', billingType: 'on_demand' });
  assert.deepEqual(context.offerings.map(row => [row.id, row.selected, row.favorite, row.fixed_usd_gpu_hour]), [['a', true, false, 5.515], ['b', false, true, undefined]]);
  assert.deepEqual(refs.map(row => row.id), ['a', 'b']);
  assert.equal(context.offerings[0].provider, 'p-a');
  assert.ok(context.revision.length >= 1 && context.revision.length <= 128);
  assert.equal(Object.hasOwn(context, 'selection'), false);
  assert.equal(Object.hasOwn(context, 'calculated_cost'), false);
});

test('범위는 서버 전체 범위보다 좁힌 경우만 보내고, 약정 개월은 reserved일 때만 보낸다', () => {
  const ranges = { gpu_count: { min: 1, max: 72 }, price: { min: 4.8, max: 8 }, memory_gb: null };
  assert.deepEqual(marketFiltersForContext({ gpuCount: [8, 8], price: [4.8, 8], ranges }), { gpuCount: [8, 8] });
  assert.deepEqual(marketFiltersForContext({ price: [4.8, 5], ranges }), { price: [4.8, 5] });
  assert.deepEqual(marketFiltersForContext({ price: [0, 5] }), {}, '메타데이터 범위를 모르면 기본값과 구분할 수 없어 뺀다');
  assert.deepEqual(marketFiltersForContext({ billingType: 'on_demand', contractMonths: '36' }), { billingType: 'on_demand' });
  assert.deepEqual(marketFiltersForContext({ billingType: 'reserved', contractMonths: '36' }), { billingType: 'reserved', contractMonths: 36 });
});

test('원가 초안은 실제 입력만 숫자로, 빈칸·예시값·형식 오류는 빼고 직접 입력한 0은 지킨다', () => {
  const draft = { model: 'B300', gpuCount: '8', network: '0', operations: '800000', facility: '', margin: '18', usage: '12a', billingHours: '744' };
  assert.deepEqual(costDraftForContext(draft, { presetKeys: new Set(['billingHours']) }),
    { model: 'B300', gpuCount: 8, margin: 18, network: 0, operations: 800000 });
});

test('현재 입력으로 성공한 계산이 있을 때만 calculated_cost를 BE 응답 키에서 매핑한다', () => {
  const result = { cost_per_gpu_hour_krw: 5600, recommended_price_krw: 7000, recommended_price_usd: 5 };
  const calculated = calculatedCostForContext(result, { fx_krw_per_usd: 1400 });
  assert.deepEqual(calculated, { cost_krw_gpu_hour: 5600, minimum_krw_gpu_hour: 7000, minimum_usd_gpu_hour: 5, exchange_rate: 1400 });
  assert.equal(calculatedCostForContext(result, { fx_krw_per_usd: 0 }), null);
  const { context } = buildViewContext({ ...base, page: 'cost', hasCostResult: true, calculatedCost: calculated, costRecordId: 12 });
  assert.deepEqual(context.calculated_cost, calculated);
  assert.equal(context.cost_record_id, 12);
  const stale = buildViewContext({ ...base, page: 'cost', hasCostResult: false, calculatedCost: calculated, costRecordId: 0 }).context;
  assert.equal(Object.hasOwn(stale, 'calculated_cost'), false, '결과가 현재 입력과 맞지 않으면 이전 값을 보내지 않는다');
  assert.equal(Object.hasOwn(stale, 'cost_record_id'), false);
});

test('selection은 sector가 있어야 하고 담은 상품은 모두 selected, 발췌는 3,200자로 자른다', () => {
  const { context } = buildViewContext({ ...base, sector: 'offers', selection: 'Seeweb · B300 · 8장', offerings: [{ item: item('b') }] });
  assert.deepEqual(context.selection, { excerpt: 'Seeweb · B300 · 8장' });
  assert.equal(context.sector, 'offers');
  assert.ok(context.offerings.every(row => row.selected));
  assert.equal(Object.hasOwn(buildViewContext({ ...base, selection: '선택' }).context, 'selection'), false);
  assert.equal(Array.from(selectionForContext('가'.repeat(3300)).excerpt).length, 3200);
  assert.equal(selectionForContext('   '), null);
});

test('revision은 계정·필터·상품이 바뀌면 달라지고 가리킨 구역·허용 동작으로는 바뀌지 않는다', () => {
  const first = buildViewContext({ ...base, account: 1 }).context.revision;
  assert.equal(buildViewContext({ ...base, account: 1, sector: 'trend', capabilities: [], followupCapabilities: base.capabilities }).context.revision, first);
  assert.notEqual(buildViewContext({ ...base, account: 2 }).context.revision, first);
  assert.notEqual(buildViewContext({ ...base, account: 1, filters: { ...base.filters, billingType: 'spot' } }).context.revision, first);
  assert.notEqual(buildViewContext({ ...base, account: 1, offerings: base.offerings.slice().reverse() }).context.revision, first);
  assert.equal(buildViewContext({ ...base, revision: 'sel-38' }).context.revision, 'sel-38');
});

test('list_billing_type은 가격 화면에서 알려 준 목록 탭만 싣고(전체 탭은 all), 다른 화면·모르는 값이면 뺀다', () => {
  const tab = buildViewContext({ ...base, listBillingType: 'reserved' }).context;
  assert.equal(tab.list_billing_type, 'reserved');
  assert.equal(tab.filters.billingType, 'on_demand', '위쪽 필터와 달라도 각자 그대로 보낸다');
  assert.equal(buildViewContext({ ...base, listBillingType: 'all' }).context.list_billing_type, 'all');
  for (const listBillingType of [null, undefined, '', 'monthly']) {
    assert.equal(Object.hasOwn(buildViewContext({ ...base, listBillingType }).context, 'list_billing_type'), false);
  }
  assert.equal(Object.hasOwn(buildViewContext({ ...base, page: 'cost', listBillingType: 'reserved' }).context, 'list_billing_type'), false);
  // 사용자가 탭만 바꿔도 화면이 바뀐 것이라 revision이 달라진다.
  assert.notEqual(buildViewContext({ ...base, listBillingType: 'spot' }).context.revision, tab.revision);
});

test('목적 화면을 열 수 없는 동작은 광고하지 않고, 읽기 전용 질문은 capabilities []와 followup을 따로 보낸다', () => {
  const { context } = buildViewContext({ ...base, pages: ['prices'], capabilities: [...base.capabilities, 'preview_document', 'unknown'] });
  assert.deepEqual(context.capabilities, ['navigate', 'apply_filters', 'set_favorites', 'focus_offering']);
  const readOnly = buildViewContext({ ...base, capabilities: [], followupCapabilities: ['navigate', 'compare_offerings'] }).context;
  assert.deepEqual(readOnly.capabilities, []);
  assert.deepEqual(readOnly.followup_capabilities, ['navigate', 'compare_offerings']);
});

test('상품 50개 제한과 중복 상품 제거', () => {
  const offerings = Array.from({ length: 52 }, (_, index) => item(`o${index}`));
  const { context, refs } = buildViewContext({ ...base, offerings: [...offerings, item('o0')] });
  assert.equal(context.offerings.length, 50);
  assert.equal(refs.length, 50);
  assert.equal(context.offerings_truncated, true);
});

test('응답 예시 A(compare_offerings)를 그대로 해석하고 revision·광고·인덱스가 다르면 묶음 전체를 버린다', () => {
  const { context } = buildViewContext({ ...base, revision: 'sel-38' });
  const batch = parseWorkspaceBatch({ revision: 'sel-38', actions: [{ type: 'compare_offerings', indices: [0, 1] }] }, context);
  assert.deepEqual(batch.actions, [{ type: 'compare_offerings', indices: [0, 1] }]);
  assert.deepEqual(batch.resolvedOfferings, []);
  assert.throws(() => parseWorkspaceBatch({ revision: 'other', actions: [{ type: 'navigate', page: 'cost' }] }, context), /다른 화면/);
  assert.throws(() => parseWorkspaceBatch({ revision: 'sel-38', actions: [{ type: 'preview_document', page: 'quote', source: 'cost_result' }] }, context), /지원하지 않는/);
  assert.throws(() => parseWorkspaceBatch({ revision: 'sel-38', actions: [{ type: 'compare_offerings', indices: [0, 2] }] }, context), /비교할 상품/);
  assert.throws(() => parseWorkspaceBatch({ revision: 'sel-38', actions: [] }, context), /개수/);
  assert.throws(() => parseWorkspaceBatch({ revision: 'sel-38', actions: [{ type: 'navigate', page: 'cost' }] }, null), /화면 상태를 보내지 않은/);
  assert.equal(parseWorkspaceBatch(undefined, context), null);
});

test('resolved_offerings는 원래 목록 뒤 인덱스로 쓰고, billed_hours·focus_offering을 해석한다', () => {
  const { context } = buildViewContext({ ...base, revision: 'r1' });
  const extra = { id: 'c', model: 'B300', provider: 'bentaus', gpu_count: 8, billing_type: 'on_demand', fixed_usd_gpu_hour: 4.9, selected: false, favorite: false };
  const batch = parseWorkspaceBatch({ revision: 'r1', resolved_offerings: [extra], market_summary: { model: 'B300', matched: 4, failed_source_count: 0 },
    actions: [{ type: 'compare_offerings', indices: [0, 2], billed_hours: [400, 60] }, { type: 'focus_offering', indices: [2] }] }, context);
  assert.equal(batch.resolvedOfferings[0].id, 'c');
  assert.deepEqual(batch.actions[0], { type: 'compare_offerings', indices: [0, 2], billedHours: [400, 60] });
  assert.equal(batch.marketSummary.matched, 4);
  assert.throws(() => parseWorkspaceBatch({ revision: 'r1', actions: [{ type: 'focus_offering', indices: [2] }] }, context), /열 상품/);
  assert.throws(() => parseWorkspaceBatch({ revision: 'r1', actions: [{ type: 'compare_offerings', indices: [0, 1], billed_hours: [800, 1] }] }, context), /사용 시간/);
  assert.throws(() => parseWorkspaceBatch({ revision: 'r1', resolved_offerings: [{ ...extra, id: 'a' }], actions: [{ type: 'navigate', page: 'cost' }] }, context), /겹쳐요/);
});

test('원가 동작: 저장 원가 기준, 0원 보존, 청구서 범위, 범위 밖 값 거부', () => {
  const { context } = buildViewContext({ ...base, page: 'cost', revision: 'cost-12' });
  const batch = parseWorkspaceBatch({ revision: 'cost-12', actions: [
    { type: 'patch_cost', changes: { gpuCount: 8, network: 0 }, basis_calculation_id: 12 },
    { type: 'calculate_cost' },
    { type: 'prepare_invoice', mode: 'empty_only', fields: ['network', 'operations'] },
  ] }, context);
  assert.deepEqual(batch.actions[0], { type: 'patch_cost', changes: { gpuCount: 8, network: 0 }, basisCalculationId: 12 });
  assert.deepEqual(batch.actions[2], { type: 'prepare_invoice', mode: 'empty_only', fields: ['network', 'operations'] });
  assert.match(workspaceActionLabel(batch.actions[0]), /저장 원가 #12/);
  for (const changes of [{ margin: 100 }, { gpuCount: 1.5 }, { network: null }, { network: 0.001 }, { unknown: 1 }]) {
    assert.throws(() => parseWorkspaceBatch({ revision: 'cost-12', actions: [{ type: 'patch_cost', changes }] }, context), /원가 입력/);
  }
  assert.throws(() => parseWorkspaceBatch({ revision: 'cost-12', actions: [{ type: 'prepare_invoice', mode: 'empty_only', fields: ['labor'] }] }, context), /청구서/);
});

test('preview_document는 견적·보고서 화면과 동작을 광고한 경우만, 고객 조건·기준 상품을 검사한다', () => {
  const { context } = buildViewContext({ ...base, page: 'cost', capabilities: [...base.capabilities, 'preview_document'], revision: 'q1' });
  const ok = parseWorkspaceBatch({ revision: 'q1', actions: [{ type: 'preview_document', page: 'quote', source: 'cost_result', contract_months: 36,
    customer_terms: { gpu_count: 8, unit_price_usd: 2.6, note: '8장 물량 확약 시 적용' } }] }, context);
  assert.deepEqual(ok.actions[0].customerTerms, { gpuCount: 8, unitPriceUsd: 2.6, note: '8장 물량 확약 시 적용' });
  assert.throws(() => parseWorkspaceBatch({ revision: 'q1', actions: [{ type: 'preview_document', page: 'report', source: 'cost_result' }] }, context), /미리볼 문서/);
  assert.throws(() => parseWorkspaceBatch({ revision: 'q1', actions: [{ type: 'preview_document', page: 'quote', source: 'offering' }] }, context), /기준 상품/);
  assert.throws(() => parseWorkspaceBatch({ revision: 'q1', actions: [{ type: 'preview_document', page: 'quote', source: 'cost_result', reference_price: { index: 0, change_percent: -100 } }] }, context), /기준 단가/);
});

test('apply_filters는 계약에 있는 필터 키만, 약정 개월은 reserved와 함께만 허용한다', () => {
  const { context } = buildViewContext({ ...base, revision: 'f1' });
  const batch = parseWorkspaceBatch({ revision: 'f1', actions: [{ type: 'apply_filters', changes: { gpuCount: [8, 8], price: [0, 5] }, price_currency: 'USD' }] }, context);
  assert.deepEqual(batch.actions[0], { type: 'apply_filters', changes: { gpuCount: [8, 8], price: [0, 5] }, price_currency: 'USD' });
  assert.throws(() => parseWorkspaceBatch({ revision: 'f1', actions: [{ type: 'apply_filters', changes: { billingType: 'spot', contractMonths: 36 } }] }, context), /약정/);
  assert.throws(() => parseWorkspaceBatch({ revision: 'f1', actions: [{ type: 'apply_filters', changes: { price: [5, 1] } }] }, context), /필터/);
  assert.throws(() => parseWorkspaceBatch({ revision: 'f1', actions: [{ type: 'apply_filters', changes: { sort: 'asc' } }] }, context), /필터/);
});

// 2026-12-11 | AI #115 견적 품목 단가 수정(quote_line·edit_quote_draft).
const quoteLine = { draft_id: '311', line_no: 1, model: 'H100', gpu_count: 4, contract_months: 12, unit_price_krw: 8170, unit_cost_krw: 888.89 };
const quoteBase = { ...base, page: 'quote', offerings: [], capabilities: [...workspaceCapabilities] };

test('quote_line은 견적 화면에서 형식이 맞을 때만 싣고, 단가가 바뀌면 revision도 바뀐다', () => {
  const { context } = buildViewContext({ ...quoteBase, quoteLine });
  assert.deepEqual(context.quote_line, quoteLine);
  assert.equal(Object.hasOwn(buildViewContext({ ...quoteBase, page: 'cost', quoteLine }).context, 'quote_line'), false, '다른 화면이면 서버가 400으로 거절하므로 뺀다');
  assert.equal(Object.hasOwn(buildViewContext({ ...quoteBase, quoteLine: { ...quoteLine, unit_price_krw: 8170.555 } }).context, 'quote_line'), false);
  const changed = buildViewContext({ ...quoteBase, quoteLine: { ...quoteLine, unit_price_krw: 7761.5 } }).context;
  assert.notEqual(changed.revision, context.revision);
});

test('quoteLineForContext는 필수 칸이 틀리면 null, 원가·목표는 알 때만 싣는다', () => {
  assert.equal(quoteLineForContext({ ...quoteLine, model: 'A100' }), null);
  assert.equal(quoteLineForContext({ ...quoteLine, line_no: 0 }), null);
  assert.equal(quoteLineForContext({ ...quoteLine, gpu_count: 100001 }), null);
  assert.equal(quoteLineForContext({ ...quoteLine, draft_id: ' ' }), null);
  assert.deepEqual(quoteLineForContext({ ...quoteLine, unit_cost_krw: undefined, target_margin_percent: 25 }),
    { draft_id: '311', line_no: 1, model: 'H100', gpu_count: 4, contract_months: 12, unit_price_krw: 8170, target_margin_percent: 25 });
  assert.equal(Object.hasOwn(quoteLineForContext({ ...quoteLine, target_margin_percent: 100 }), 'target_margin_percent'), false);
});

test('동작 11개를 모두 광고할 수 있다(서버 max_length 11)', () => {
  const { context } = buildViewContext(quoteBase);
  assert.equal(workspaceCapabilities.length, 11);
  assert.equal(context.capabilities.length, 11);
  assert.ok(context.capabilities.includes('edit_quote_draft'));
});

test('edit_quote_draft: 품목 지정 편집과 새 폼 열기를 해석하고, 반쪽 지정·통화·범위 오류는 묶음 전체를 버린다', () => {
  const { context } = buildViewContext({ ...quoteBase, quoteLine, revision: 'quote-14' });
  const parse = action => parseWorkspaceBatch({ revision: 'quote-14', actions: [action] }, context).actions[0];
  const scoped = parse({ type: 'edit_quote_draft', draft_id: '311', line_no: 1, unit_price: { currency: 'KRW', amount: 7761.5 } });
  assert.deepEqual(scoped, { type: 'edit_quote_draft', draftId: '311', lineNo: 1, unitPrice: { amount: 7761.5, currency: 'KRW' } });
  assert.equal(workspaceActionLabel(scoped), '미저장 견적 초안 · 품목 1 수정');
  assert.deepEqual(parse({ type: 'edit_quote_draft', model: 'B300', gpu_count: 8, contract_months: 12, unit_price: { amount: 3.3915, currency: 'USD' } }),
    { type: 'edit_quote_draft', model: 'B300', gpuCount: 8, contractMonths: 12, unitPrice: { amount: 3.3915, currency: 'USD' } });
  assert.throws(() => parse({ type: 'edit_quote_draft', draft_id: '311' }), /견적 품목/);
  assert.throws(() => parse({ type: 'edit_quote_draft', draft_id: '311', line_no: 1, unit_price: { amount: 1, currency: 'JPY' } }), /단가/);
  assert.throws(() => parse({ type: 'edit_quote_draft', gpu_count: 0 }), /GPU 수/);
  assert.throws(() => parse({ type: 'edit_quote_draft', note: 'x' }), /견적 품목/);
  const withoutQuote = buildViewContext({ ...base, revision: 'sel-1' }).context;
  assert.throws(() => parseWorkspaceBatch({ revision: 'sel-1', actions: [{ type: 'edit_quote_draft' }] }, withoutQuote), /지원하지 않는/);
});
