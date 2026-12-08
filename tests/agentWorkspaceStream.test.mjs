// 2026-12-08 | AI V3 SSE 재생(docs/fe-workspace-handoff.md 요청 예시 A ↔ SSE). 실제 AI 없이 파서·요청 본문·인증 중계를 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chatRequestBody, createAgentStream } from '../src/services/agentStream.js';
import { buildViewContext } from '../src/utils/workspaceContract.js';
import { createChatAuthMiddleware } from '../dev/localChatAuth.js';
import { createFavoriteStore } from '../src/services/favoriteStore.js';

const rid = 'a7d5748a-cb46-459b-9285-83972e4e1d62';
const conversation = '0df65762-8f52-4523-a14f-6f44ac638ec7';
const frame = (event, fields, sequence) => `event: ${event}\nid: ${rid}:${sequence}\ndata: ${JSON.stringify({ schema_version: 1, request_id: rid, sequence, ...fields })}\n\n`;
const sse = (list, headers = {}) => new Response(list.map(([name, payload], index) => frame(name, payload, index + 1)).join(''),
  { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', ...headers } });
const offering = id => ({ id, model: 'B300', providerId: id, providerName: id, name: null, gpu_count: 8, memory_gb_per_gpu: null, billing_type: 'reserved', contract_months: 36 });
const { context } = buildViewContext({ page: 'prices', pages: ['prices', 'comparison'], sector: 'offers', capabilities: ['compare_offerings'], revision: 'sel-38',
  selection: 'B300 8장 36개월 약정 상품 두 개', offerings: [{ item: offering('example-a') }, { item: offering('example-b') }] });
const data = status => ({ schema_version: 1, status, intent: status === 'selection_result' ? 'selection' : 'workspace', model: null, sample_count: 0, provider_count: 0, rows: [], missing_fields: [] });
const exampleA = [
  ['status', { stage: 'accepted' }], ['status', { stage: 'analyzing' }],
  ['result', { format: 'markdown', answer: '선택한 두 상품의 비교 화면을 요청했어요.', data: data('workspace_actions'),
    workspace: { revision: 'sel-38', actions: [{ type: 'compare_offerings', indices: [0, 1] }] },
    suggested_questions: ['두 상품의 시간당 단가 차이를 설명해줘.', '내 즐겨찾기 목록을 열어줘.', '이 비교 결과로 분석 보고서 초안을 열어줘.'], conversation_id: conversation }],
  ['done', { outcome: 'completed' }],
];

test('요청 예시 A: view_context를 그대로 보내고 SSE의 workspace·추천 3개·대화 ID를 읽는다', async () => {
  let sent;
  const stream = createAgentStream({ fetchImpl: async (_url, init) => { sent = JSON.parse(init.body); return sse(exampleA, { 'X-Conversation-Id': conversation }); } });
  const result = await stream({ endpoint: '/chat', message: '선택한 상품들을 비교 화면에 열어줘.', conversationId: conversation, viewContext: context });
  assert.deepEqual(Object.keys(sent).sort(), ['conversation_id', 'message', 'view_context']);
  assert.equal(sent.view_context.protocol_version, 3);
  assert.deepEqual(sent.view_context.selection, { excerpt: 'B300 8장 36개월 약정 상품 두 개' });
  assert.ok(sent.view_context.offerings.every(row => row.selected));
  assert.deepEqual(result.workspace.actions, [{ type: 'compare_offerings', indices: [0, 1] }]);
  assert.equal(result.suggestedQuestions.length, 3);
  assert.equal(result.conversationId, conversation);
  assert.equal(result.requestId, rid);
  assert.equal(result.workspaceError, null);
});

test('일반 답변·빈 추천·선택 설명(selection_result)은 화면 동작 없이 답변만 남는다', async () => {
  const plain = [['result', { format: 'markdown', answer: '설명', data: data('selection_result'), suggested_questions: [] }], ['done', { outcome: 'completed' }]];
  const result = await createAgentStream({ fetchImpl: async () => sse(plain) })({ endpoint: '/chat', message: '설명해줘', viewContext: context });
  assert.equal(result.answer, '설명');
  assert.equal(result.workspace, null);
  assert.deepEqual(result.suggestedQuestions, []);
});

test('다른 화면용·광고하지 않은 동작은 답변은 보여 주고 동작만 버린다', async () => {
  const stale = exampleA.map(([name, payload]) => [name, name === 'result' ? { ...payload, workspace: { revision: 'other', actions: [{ type: 'navigate', page: 'cost' }] } } : payload]);
  const result = await createAgentStream({ fetchImpl: async () => sse(stale) })({ endpoint: '/chat', message: '질문', viewContext: context });
  assert.equal(result.answer, '선택한 두 상품의 비교 화면을 요청했어요.');
  assert.equal(result.workspace, null);
  assert.match(result.workspaceError, /다른 화면/);
});

test('완료 전에 끊기면 실패로 끝나 동작을 넘기지 않는다', async () => {
  await assert.rejects(createAgentStream({ fetchImpl: async () => sse(exampleA.slice(0, 3)) })({ endpoint: '/chat', message: '질문', viewContext: context }));
});

test('새 대화와 대화 ID를 함께 보내지 않는다(서버 400 규칙)', () => {
  assert.deepEqual(chatRequestBody({ message: ' 질문 ', conversationId: conversation, newConversation: true }), { message: '질문', new_conversation: true });
  assert.deepEqual(chatRequestBody({ message: '질문', conversationId: 'not-a-uuid' }), { message: '질문' });
});

function fakeRes() {
  const res = { status: null, writeHead(status) { res.status = status; return res; }, end() { return res; } };
  return res;
}
test('로컬 채팅 인증 중계: 브라우저 X-User-Id는 지우고 BE /me로 확인한 ID만 붙인다', async () => {
  const calls = [];
  const middleware = createChatAuthMiddleware({ backendOrigin: 'http://be.test/', fetchImpl: async (url, init) => {
    calls.push([url, init.headers.Authorization]);
    return init.headers.Authorization === 'Bearer good' ? new Response(JSON.stringify({ success: true, data: { user_id: 7 } }), { status: 200 }) : new Response('{}', { status: 401 });
  } });
  const run = async (method, url, headers) => {
    const req = { method, url, headers: { ...headers } }, res = fakeRes(); let passed = false;
    await middleware(req, res, () => { passed = true; });
    return { req, res, passed };
  };
  const ok = await run('POST', '/api/v1/chat/stream', { authorization: 'Bearer good', 'x-user-id': '999' });
  assert.equal(ok.passed, true);
  assert.equal(ok.req.headers['x-user-id'], '7');
  assert.deepEqual(calls[0], ['http://be.test/api/v1/me', 'Bearer good']);
  const denied = await run('GET', '/api/v1/chat/history?conversation_id=x', { authorization: 'Bearer bad', 'x-user-id': '7' });
  assert.equal(denied.passed, false);
  assert.equal(denied.res.status, 401);
  assert.equal(denied.req.headers['x-user-id'], undefined);
  assert.equal((await run('POST', '/api/v1/chat/stream', {})).res.status, 401);
  assert.equal((await run('DELETE', '/api/v1/chat/stream', { authorization: 'Bearer good' })).res.status, 404);
  assert.equal((await run('GET', '/ready', {})).passed, true);
});

test('set_favorites용 setFavorite: 원하는 상태면 건너뛰고, 아니면 기존 저장 경로로 바꾼다', async () => {
  const values = new Map();
  const store = createFavoriteStore({ enabled: false, auth: { getSnapshot: () => ({ status: 'signed-out' }), subscribe: () => () => {} },
    storage: () => ({ getItem: name => values.get(name) ?? null, setItem: (name, value) => values.set(name, value) }) });
  store.start();
  const target = offering('example-a');
  assert.equal(await store.setFavorite(target, false), 'unchanged');
  assert.equal(await store.setFavorite(target, true), 'changed');
  assert.equal(await store.setFavorite(target, true), 'unchanged');
  assert.equal(store.getSnapshot().favorites.length, 1);
  assert.equal(await store.setFavorite(target, false), 'changed');
  assert.equal(store.getSnapshot().favorites.length, 0);
  store.stop();
});

const compiled = await build({ entryPoints: ['src/services/workspaceOfferings.js'], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent' });
const { verifyResolvedOffering } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
test('목록 밖 상품은 BE 상세의 계약 방식·약정·단가와 맞을 때만 FE 상품으로 바꾼다', async () => {
  const detail = { id: 'c', name: 'B300 x8', billing_type: 'reserved', contract_months: 36, memory_gb_per_gpu: 288, normalized_price_usd_per_gpu_hour: 2.5, listing_status: 'listed' };
  const getPrice = async (resource, query) => { assert.equal(resource, 'offering'); assert.equal(query.offering_id, 'c'); return detail; };
  const row = { id: 'c', model: 'B300', provider: 'bentaus', gpu_count: 8, billing_type: 'reserved', contract_months: 36, fixed_usd_gpu_hour: 2.5 };
  assert.deepEqual(await verifyResolvedOffering(row, { getPrice }), { id: 'c', model: 'B300', providerId: 'bentaus', providerName: 'bentaus', name: 'B300 x8',
    gpu_count: 8, memory_gb_per_gpu: 288, billing_type: 'reserved', contract_months: 36 });
  await assert.rejects(verifyResolvedOffering({ ...row, fixed_usd_gpu_hour: 2.6 }, { getPrice }), /단가/);
  await assert.rejects(verifyResolvedOffering({ ...row, contract_months: 12 }, { getPrice }), /약정/);
  await assert.rejects(verifyResolvedOffering(row, { getPrice: async () => ({ ...detail, listing_status: 'delisted' }) }), /판매가 끝난/);
});
