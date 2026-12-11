// 2026-12-08 | AI 화면 동작 실행 규칙(docs/fe-workspace-handoff.md 4절): 완료 뒤 request_id당 1회, 화면이 바뀌면 0회, 실패하면 남은 단계 중단.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceLedger, haltedRun, runWorkspaceBatch, workspaceRunSummary } from '../src/utils/workspaceRunner.js';
import { createWorkspaceRegistry } from '../src/utils/workspaceRegistry.js';
import { comparisonFromSnapshot, invoiceValuesForPlan, patchCostDraft, resolveFilterChanges } from '../src/utils/workspaceActions.js';
import { parseWorkspaceBatch } from '../src/utils/workspaceContract.js';
import { applyQuoteLineEdit } from '../src/utils/quoteModel.js';

const item = (id, extra = {}) => ({ id, model: 'B300', providerId: id, providerName: id, name: null, gpu_count: 8, memory_gb_per_gpu: 288, billing_type: 'on_demand', contract_months: null, ...extra });

// 작은 가짜 화면: 페이지·필터·비교 선택을 상태로 갖고 등록소에 app 구역으로 등록한다.
function fakeScreen({ verifyOffering, busyTurns = 0 } = {}) {
  const screen = { page: 'prices', billingType: 'on_demand', comparison: [], calls: [], busy: busyTurns };
  const registry = createWorkspaceRegistry({ settle: async () => { if (screen.busy > 0) screen.busy -= 1; }, verifyOffering, quietTimeoutMs: 1000 });
  const handlers = {
    navigate: async ({ page }, { implicit } = {}) => { screen.calls.push(['navigate', page, Boolean(implicit)]); screen.page = page; },
    apply_filters: async action => { screen.calls.push(['apply_filters']); screen.billingType = action.changes.billingType ?? screen.billingType; },
    compare_offerings: async (action, { refs }) => { screen.calls.push(['compare_offerings', action.indices]); screen.comparison = comparisonFromSnapshot(refs, action.indices); },
    calculate_cost: async () => { screen.calls.push(['calculate_cost']); throw new Error('입력값을 확인해 주세요.'); },
  };
  registry.register('app', { current: { base: true, order: 0, handlers,
    read: () => ({ page: screen.page, pages: ['prices', 'comparison', 'cost'], currency: 'USD', account: 1, busy: screen.busy > 0,
      filters: { model: 'B300', billingType: screen.billingType },
      offerings: [...screen.comparison.map(row => ({ item: row, selected: true })), { item: item('a') }, { item: item('b') }] }) } });
  return { screen, registry };
}
const parse = (snapshot, actions, extra = {}) => parseWorkspaceBatch({ revision: snapshot.context.revision, actions, ...extra }, snapshot.context);

test('완료 응답의 동작을 순서대로 한 번만 실행하고, 목적 화면을 먼저 연다', async () => {
  const { screen, registry } = fakeScreen();
  const snapshot = registry.capture();
  const batch = parse(snapshot, [{ type: 'apply_filters', changes: { billingType: 'spot' } }, { type: 'compare_offerings', indices: [0, 1] }]);
  const progress = [];
  const result = await registry.execute({ requestId: 'r1', batch, snapshot, onProgress: value => progress.push(value.status) });
  assert.equal(result.status, 'completed');
  assert.deepEqual(screen.calls, [['navigate', 'prices', true], ['apply_filters'], ['navigate', 'comparison', true], ['compare_offerings', [0, 1]]]);
  assert.deepEqual(screen.comparison.map(row => row.id), ['a', 'b'], '1단계로 목록이 바뀌어도 요청 당시 순서로 해석');
  assert.equal(progress.at(-1), 'completed');
  assert.equal(registry.getRun().requestId, 'r1');
  const again = await registry.execute({ requestId: 'r1', batch, snapshot });
  assert.equal(again.status, 'duplicate');
  assert.equal(screen.calls.length, 4, '같은 완료 이벤트를 다시 받아도 총 1회');
  assert.match(workspaceRunSummary(result), /^화면 동작 완료 · 가격 대시보드 필터 변경 → 상품 2개 비교 화면 열기$/);
});

test('질문 뒤 사용자가 필터를 바꿨으면 0회 실행(stale)', async () => {
  const { screen, registry } = fakeScreen();
  const snapshot = registry.capture();
  screen.billingType = 'reserved';
  const result = await registry.execute({ requestId: 'r2', batch: parse(snapshot, [{ type: 'compare_offerings', indices: [0, 1] }]), snapshot });
  assert.equal(result.status, 'stale');
  assert.deepEqual(screen.calls, []);
  assert.deepEqual(result.steps.map(step => step.status), ['skipped']);
});

test('한 단계가 실패하면 남은 단계는 건너뛰고 앞 단계 결과는 남긴다', async () => {
  const { screen, registry } = fakeScreen();
  const snapshot = registry.capture();
  const result = await registry.execute({ requestId: 'r3', snapshot,
    batch: parse(snapshot, [{ type: 'apply_filters', changes: { billingType: 'spot' } }, { type: 'calculate_cost' }, { type: 'navigate', page: 'prices' }]) });
  assert.equal(result.status, 'failed');
  assert.deepEqual(result.steps.map(step => step.status), ['done', 'failed', 'skipped']);
  assert.equal(screen.billingType, 'spot');
  assert.match(workspaceRunSummary(result), /^1\/3단계까지 적용 · 입력값을 확인해 주세요\.$/);
});

test('중단 신호가 오면 다음 단계부터 실행하지 않는다', async () => {
  const { screen, registry } = fakeScreen();
  const snapshot = registry.capture();
  const controller = new AbortController();
  controller.abort();
  const result = await registry.execute({ requestId: 'r4', snapshot, signal: controller.signal, batch: parse(snapshot, [{ type: 'navigate', page: 'cost' }]) });
  assert.equal(result.status, 'cancelled');
  assert.deepEqual(screen.calls, []);
});

test('조회 중(busy)인 구역이 끝날 때까지 기다린 뒤 다음 단계의 기준 revision을 잡는다', async () => {
  const { screen, registry } = fakeScreen();
  const snapshot = registry.capture();
  const batch = parse(snapshot, [{ type: 'apply_filters', changes: { billingType: 'spot' } }, { type: 'navigate', page: 'cost' }]);
  screen.busy = 3; // 필터 적용 뒤 목록 조회가 3번의 반영 동안 이어진다고 가정(busy는 revision에 들어가지 않는다)
  const result = await registry.execute({ requestId: 'r5', batch, snapshot });
  assert.equal(result.status, 'completed');
  assert.equal(screen.busy, 0, '조회가 끝날 때까지 반영을 기다렸다');
  assert.equal(screen.page, 'cost');
});

test('목록 밖 상품(resolved_offerings)은 BE 대조를 마쳐야 실행하고, 실패하면 아무것도 하지 않는다', async () => {
  const verified = [];
  const ok = fakeScreen({ verifyOffering: async row => { verified.push(row.id); return item(row.id, { providerName: 'Bentaus' }); } });
  let snapshot = ok.registry.capture();
  const extra = [{ id: 'c', model: 'B300', provider: 'bentaus', billing_type: 'on_demand' }];
  const result = await ok.registry.execute({ requestId: 'r6', snapshot, batch: parse(snapshot, [{ type: 'compare_offerings', indices: [0, 2] }], { resolved_offerings: extra }) });
  assert.equal(result.status, 'completed');
  assert.deepEqual(verified, ['c']);
  assert.deepEqual(ok.screen.comparison.map(row => row.id), ['a', 'c']);

  const bad = fakeScreen({ verifyOffering: async () => { throw new Error('단가가 서버 상품과 달라요.'); } });
  snapshot = bad.registry.capture();
  const failed = await bad.registry.execute({ requestId: 'r7', snapshot, batch: parse(snapshot, [{ type: 'compare_offerings', indices: [0, 2] }], { resolved_offerings: extra }) });
  assert.equal(failed.status, 'failed');
  assert.match(failed.error, /단가가 서버 상품과 달라요/);
  assert.deepEqual(bad.screen.calls, []);
});

test('선택 영역 질문: 고른 상품만 selected로 보내고 revision은 전체 화면 기준이라 실행 직전 값과 맞는다', async () => {
  const { screen, registry } = fakeScreen();
  const full = registry.capture();
  const picked = registry.capture({ sector: 'offers', selection: { excerpt: 'b 상품 한 줄', offeringKeys: [JSON.stringify(['B300', 'b'])] }, capabilities: [] });
  assert.equal(picked.context.revision, full.context.revision);
  assert.deepEqual(picked.context.offerings.map(row => [row.id, row.selected]), [['b', true]]);
  assert.deepEqual(picked.context.capabilities, []);
  assert.deepEqual(picked.context.followup_capabilities, full.context.capabilities);
  assert.deepEqual(picked.context.selection, { excerpt: 'b 상품 한 줄' });
  // 읽기 전용 턴에 온 동작은 광고하지 않은 동작이라 버린다.
  assert.throws(() => parse(picked, [{ type: 'navigate', page: 'cost' }]), /지원하지 않는/);
  const allowed = registry.capture({ sector: 'offers', selection: { excerpt: 'b', offeringKeys: [JSON.stringify(['B300', 'b'])] }, capabilities: ['focus_offering', 'navigate'] });
  assert.deepEqual(allowed.context.capabilities, ['navigate'], '화면이 등록하지 않은 동작은 허용 목록에서 빠진다');
  assert.equal(screen.calls.length, 0);
});

test('가격표 구역이 알린 계약 탭은 가격 화면일 때만 list_billing_type으로 실리고 선택 영역 질문에도 간다', () => {
  const { screen, registry } = fakeScreen();
  registry.register('offers:prices', { current: { order: 10,
    read: base => base?.page === 'prices' ? { listBillingType: 'reserved', offerings: [] } : null } });
  assert.equal(registry.capture().context.list_billing_type, 'reserved');
  assert.equal(registry.capture({ sector: 'offers', selection: { excerpt: 'Reserved 목록' }, capabilities: [] }).context.list_billing_type, 'reserved');
  screen.page = 'cost';
  assert.equal(Object.hasOwn(registry.capture().context, 'list_billing_type'), false);
});

test('haltedRun은 모든 단계를 건너뜀으로 표시한다', () => {
  const run = haltedRun({ actions: [{ type: 'navigate', page: 'cost' }] }, 'failed', '이유');
  assert.deepEqual(run, { status: 'failed', steps: [{ type: 'navigate', label: '원가 계산 화면 열기', status: 'skipped', error: null }], error: '이유' });
});

test('ledger는 처음 보는 request_id만 허용한다', () => {
  const ledger = createWorkspaceLedger(2);
  assert.equal(ledger.claim('a'), true);
  assert.equal(ledger.claim('a'), false);
  assert.equal(ledger.claim(''), false);
  ledger.claim('b'); ledger.claim('c');
  assert.equal(ledger.has('a'), false, '오래된 ID는 한도를 넘으면 잊는다');
});

const metadata = { gpu_model: 'B300', billing_types: [{ code: 'on_demand', contract_months: [] }, { code: 'reserved', contract_months: [12, 36] }],
  providers: [{ id: 'seeweb', name: 'Seeweb' }], regions: [{ code: 'DE', label: 'Germany' }],
  ranges: { gpu_count: { min: 1, max: 8 }, price: { min: 4.8, max: 8 }, memory_gb: null } };

test('국외와 해외 요청은 overseas 필터로 전달', () => {
  for (const region of ['국외', '해외', 'overseas']) {
    assert.equal(resolveFilterChanges({ action: { changes: { region } }, model: 'B300', models: ['B300'], metadata }).filters.region, 'overseas');
  }
});

test('apply_filters: 슬라이더와 겹치는 구간만 적용(0~5 → 4.8~5), 겹치지 않거나 통화가 다르면 실패', () => {
  const resolved = resolveFilterChanges({ action: { changes: { price: [0, 5], gpuCount: [8, 8], provider: 'Seeweb', region: 'germany' }, price_currency: 'USD' },
    model: 'B300', models: ['B300'], metadata, currency: 'USD' });
  assert.deepEqual(resolved, { model: 'B300', filters: { billingType: 'on_demand', contractMonths: 'all', region: 'DE', provider: 'seeweb', gpuCount: [8, 8], price: [4.8, 5] } });
  assert.throws(() => resolveFilterChanges({ action: { changes: { price: [0, 4] }, price_currency: 'USD' }, model: 'B300', models: ['B300'], metadata }), /겹치지 않아요/);
  assert.throws(() => resolveFilterChanges({ action: { changes: { price: [0, 5] }, price_currency: 'USD' }, model: 'B300', models: ['B300'], metadata, currency: 'KRW' }), /KRW 화면/);
  const reserved = resolveFilterChanges({ action: { changes: { billingType: 'reserved', contractMonths: 36 } }, model: 'B300', models: ['B300'], metadata });
  assert.equal(reserved.filters.contractMonths, '36');
  assert.throws(() => resolveFilterChanges({ action: { changes: { billingType: 'reserved', contractMonths: 24 } }, model: 'B300', models: ['B300'], metadata }), /24개월/);
  assert.throws(() => resolveFilterChanges({ action: { changes: { model: 'H200' } }, model: 'B300', models: ['B300'], metadata }), /H200/);
});

test('patch_cost는 바꾼 칸만 문자열 입력으로, 예시값 표시를 해제하고 0을 지킨다', () => {
  const { draft, presetKeys } = patchCostDraft({ gpuCount: '24', network: '', margin: '20' }, new Set(['network', 'margin']), { gpuCount: 8, network: 0 });
  assert.deepEqual(draft, { gpuCount: '8', network: '0', margin: '20' });
  assert.deepEqual([...presetKeys], ['margin']);
});

test('prepare_invoice: empty_only는 빈칸·예시값만, fields는 지정 항목만 채운다', () => {
  const values = { facility: '100', network: '200', operations: '300', billingHours: '700' };
  const draft = { facility: '', network: '0', operations: '50', billingHours: '744' };
  assert.deepEqual(invoiceValuesForPlan(values, null, draft), values);
  assert.deepEqual(invoiceValuesForPlan(values, { mode: 'empty_only', fields: null }, draft, new Set(['billingHours'])), { facility: '100', billingHours: '700' });
  assert.deepEqual(invoiceValuesForPlan(values, { mode: 'replace', fields: ['network', 'operations'] }, draft), { network: '200', operations: '300' });
});

test('목록 탭과 상단 계약 필터는 별도 전송하고 탭 변경은 revision에 반영한다', () => {
  const registry = createWorkspaceRegistry();
  let listBillingType = 'spot';
  registry.register('app', {current:{base:true,read:()=>({
    page:'prices',pages:['prices'],filters:{model:'H100',billingType:'all'},
  })}});
  registry.register('offers', {current:{read:()=>({listBillingType})}});
  const initial = registry.capture();
  assert.equal(initial.context.filters.billingType, 'all');
  assert.equal(initial.context.list_billing_type, 'spot');
  assert.equal(registry.capture({sector:'market'}).context.filters.billingType, 'all');
  listBillingType = 'reserved';
  const changed = registry.capture();
  assert.equal(changed.context.list_billing_type, 'reserved');
  assert.notEqual(changed.context.revision, initial.context.revision);
  assert.equal(registry.capture({sector:'trend'}).context.revision, changed.context.revision);
});

// 2026-12-11 | AI #115: 견적 편집기 구역이 고른 품목을 알리고, 같은 품목에 온 edit_quote_draft만 실행한다.
function fakeQuoteScreen() {
  const screen = { page: 'quote', price: 8170, calls: [] };
  const registry = createWorkspaceRegistry({ settle: async () => {}, quietTimeoutMs: 1000 });
  registry.register('app', { current: { base: true, order: 0,
    handlers: { navigate: async ({ page }) => { screen.calls.push(['navigate', page]); screen.page = page; } },
    read: () => ({ page: screen.page, pages: ['prices', 'cost', 'quote'], currency: 'KRW', account: 1, filters: { model: 'H100' } }) } });
  const quoteLine = () => ({ draft_id: '311', line_no: 1, model: 'H100', gpu_count: 4, contract_months: 12, unit_price_krw: screen.price });
  registry.register('quote', { current: { order: 20,
    read: base => base?.page === 'quote' ? { quoteLine: quoteLine() } : null,
    handlers: { edit_quote_draft: async action => {
      if (action.draftId !== '311' || action.lineNo !== 1) throw new Error('지금 열린 견적 품목과 달라 바꾸지 않았어요.');
      const next = applyQuoteLineEdit({ gpuCount: '4', months: '12', unitPrice: String(screen.price) }, action);
      screen.calls.push(['edit_quote_draft', Number(next.unitPrice)]); screen.price = Number(next.unitPrice);
    } } } });
  return { screen, registry };
}
const editAction = { type: 'edit_quote_draft', draft_id: '311', line_no: 1, unit_price: { currency: 'KRW', amount: 7761.5 } };

test('견적 화면: 고른 품목을 quote_line으로 보내고 edit_quote_draft를 한 번 실행한다', async () => {
  const { screen, registry } = fakeQuoteScreen();
  const snapshot = registry.capture();
  assert.equal(snapshot.context.quote_line.unit_price_krw, 8170);
  assert.ok(snapshot.context.capabilities.includes('edit_quote_draft'));
  const result = await registry.execute({ requestId: 'q1', batch: parse(snapshot, [editAction]), snapshot });
  assert.equal(result.status, 'completed');
  assert.equal(screen.price, 7761.5);
  assert.deepEqual(screen.calls.filter(call => call[0] === 'edit_quote_draft'), [['edit_quote_draft', 7761.5]]);
});

test('견적 화면: 지금과 다른 GPU 수가 오면 실행하지 않고 직접 고치도록 안내한다', async () => {
  const { screen, registry } = fakeQuoteScreen();
  const snapshot = registry.capture();
  const result = await registry.execute({ requestId: 'q3', batch: parse(snapshot, [{ ...editAction, gpu_count: 8 }]), snapshot });
  assert.equal(result.status, 'failed');
  assert.equal(screen.price, 8170);
  assert.match(JSON.stringify(result), /단가만 바꿀 수 있어요/);
});

test('견적 화면: 질문 뒤 사용자가 단가를 직접 고쳤으면 늦게 온 편집 명령은 0회(stale)', async () => {
  const { screen, registry } = fakeQuoteScreen();
  const snapshot = registry.capture();
  const batch = parse(snapshot, [editAction]);
  screen.price = 8000;
  const result = await registry.execute({ requestId: 'q2', batch, snapshot });
  assert.equal(result.status, 'stale');
  assert.equal(screen.price, 8000);
});

