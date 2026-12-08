// 2026-12-08 | 데모 화면 동작(VITE_AGENT_DEMO_WORKSPACE): 실제 AI 없이 같은 모양의 workspace·추천 질문을 만드는지 확인
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildViewContext } from '../src/utils/workspaceContract.js';
import { createDemoWorkspaceReply } from '../src/services/demoWorkspace.js';

const offering = id => ({ id, model: 'B300', providerId: 'p', providerName: 'P', gpu_count: 8, billing_type: 'on_demand', contract_months: null });
const allCapabilities = ['navigate', 'apply_filters', 'compare_offerings', 'set_favorites', 'focus_offering', 'patch_cost', 'prepare_invoice'];
const pages = ['prices', 'favorites', 'picker', 'comparison', 'cost', 'quote'];
const contextFor = ({ page = 'prices', capabilities = allCapabilities, offerings = ['a', 'b', 'c'].map(id => ({ item: offering(id) })), ...rest } = {}) =>
  buildViewContext({ page, pages, capabilities, offerings, ...rest }).context;

test('낱말에 맞는 동작을 순서대로 모아 실제 응답과 같은 parseWorkspaceBatch 결과로 돌려준다', () => {
  const context = contextFor({ offerings:['a','b'].map(id => ({item:{...offering(id),billing_type:'reserved',contract_months:12}})) });
  const reply = createDemoWorkspaceReply('약정 상품만 보고 앞의 두 상품을 비교해줘.', context);
  assert.equal(reply.workspace.revision, context.revision);
  assert.deepEqual(reply.workspace.actions, [
    { type: 'apply_filters', changes: { billingType: 'reserved' } },
    { type: 'compare_offerings', indices: [0, 1] },
  ]);
  assert.match(reply.answer, /데모/);
  assert.equal(reply.suggestedQuestions.length, 3);
  assert.equal(typeof reply.requestId, 'string');
});

test('선택된 상품을 먼저 가리키고, 화면 이름이 있으면 그 화면으로 이동한다', () => {
  const context = contextFor({ offerings: [{ item: offering('a') }, { item: offering('b') }, { item: offering('c'), selected: true }] });
  assert.deepEqual(createDemoWorkspaceReply('두 개 비교해줘', context).workspace.actions, [{ type: 'compare_offerings', indices: [2, 0] }]);
  assert.deepEqual(createDemoWorkspaceReply('원가 화면으로 이동해줘.', context).workspace.actions, [{ type: 'navigate', page: 'cost' }]);
  assert.deepEqual(createDemoWorkspaceReply('GPU 16장으로 바꿔줘.', context).workspace.actions, [{ type: 'patch_cost', changes: { gpuCount: 16 } }]);
});

test('읽기 전용 선택 질문(capabilities [])과 알리지 않은 동작은 화면을 바꾸지 않는다', () => {
  const selection = contextFor({ sector: 'offers', selection: '고른 영역', capabilities: [], followupCapabilities: allCapabilities });
  const readOnly = createDemoWorkspaceReply('앞의 두 상품을 비교해줘.', selection);
  assert.equal(readOnly.workspace, null);
  assert.match(readOnly.answer, /읽기 전용/);
  const cost = createDemoWorkspaceReply('다시 계산해줘.', contextFor({ page: 'cost' }));
  assert.equal(cost.workspace, null, '원가 API가 꺼진 화면은 calculate_cost를 알리지 않는다');
  assert.equal(cost.answer, null, '맞는 동작이 없으면 기존 데모 답변을 쓰도록 비워 둔다');
});


test('데모 복합 요청은 현재 목록의 계약이 맞는 상품만 비교한다', () => {
  const spot = contextFor({ offerings:['a','b'].map(id => ({item:{...offering(id),billing_type:'spot'}})) });
  const reply = createDemoWorkspaceReply('약정 상품만 보고 두 개 비교해줘', spot);
  assert.deepEqual(reply.workspace.actions, [{type:'apply_filters',changes:{billingType:'reserved'}}]);
  assert.ok(reply.suggestedQuestions.includes('앞의 두 상품을 비교해줘.'));
  const compared = createDemoWorkspaceReply('두 개 비교해줘', spot);
  assert.ok(compared.suggestedQuestions.includes('원가 화면으로 이동해줘.'));
});
