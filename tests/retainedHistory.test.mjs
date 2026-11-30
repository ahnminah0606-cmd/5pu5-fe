import test from 'node:test';
import assert from 'node:assert/strict';
import { retainedHistoryResults } from '../src/utils/retainedHistory.js';
const a = { model: 'B300', offeringId: 'a', status: 'success', data: { rows: [] } };
const b = { model: 'B300', offeringId: 'b', status: 'error' };
const key = (targets, query = { period_months: 3, billing_type: 'all' }, revision = 0) => JSON.stringify({ targets, query, revision });
const state = { key: key([a, b]), results: [a, b] };
test('사업자 추가 중 기존 응답만 유지하며 새 관측을 생성하거나 실패를 성공으로 바꾸지 않는다', () => {
  const next = { model: 'B300', offeringId: 'c' };
  assert.deepEqual(retainedHistoryResults(state, key([a, b, next])), [a, b]);
  assert.equal(retainedHistoryResults(state, key([a]))[0], a);
  assert.deepEqual(retainedHistoryResults(state, key([])), []);
});
test('상품 ID가 같아도 모델·기간·필터·재시도가 바뀌면 이전 조건 응답을 표시하지 않는다', () => {
  assert.deepEqual(retainedHistoryResults(state, key([{ ...a, model: 'H100' }])), []);
  assert.deepEqual(retainedHistoryResults(state, key([a], { period_months: 1, billing_type: 'all' })), []);
  assert.deepEqual(retainedHistoryResults(state, key([a], { period_months: 3, billing_type: 'spot' })), []);
  assert.deepEqual(retainedHistoryResults(state, key([a], undefined, 1)), []);
  assert.deepEqual(retainedHistoryResults({ key: '', results: [] }, key([a])), []);
});
