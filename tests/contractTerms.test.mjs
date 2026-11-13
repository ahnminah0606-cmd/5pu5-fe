// # 2026-11-13 | 005 약정 목록이 없으면 고정 12개월을 추정하지 않음
import test from 'node:test';
import assert from 'node:assert/strict';
import { reservedTermOptions, selectedReservedTerm } from '../src/utils/contractTerms.js';
test('기간 목록이 비면 요약·추이 기본값도 null', () => {
  const options = reservedTermOptions({ billing_types: [{ code: 'reserved', contract_months: [] }] });
  assert.deepEqual(options, []);
  assert.equal(selectedReservedTerm(options, 12, true), null);
  assert.equal(selectedReservedTerm(options, 36), null);
  assert.deepEqual(reservedTermOptions({ billing_types: [] }), []);
});
test('지원되는 기간만 선택하고 기본값도 서버 첫 기간을 사용', () => {
  assert.equal(selectedReservedTerm([36], 12, true), 36);
  assert.equal(selectedReservedTerm([12, 36], 36, true), 36);
  assert.equal(selectedReservedTerm([12, 36], 'all'), null);
});

test('서버의 다른 양의 정수 약정도 선택 가능', () => {
  assert.equal(selectedReservedTerm([6, 18, 24, 60], '18', true), 18);
  assert.equal(selectedReservedTerm([6], 12, true), 6);
});
test('12의 배수는 년, 나머지는 개월로 표시', async () => {
  const { contractTermLabel } = await import('../src/utils/contractTerms.js');
  assert.equal(contractTermLabel(6), '6개월');
  assert.equal(contractTermLabel(18), '18개월');
  assert.equal(contractTermLabel(24), '2년');
  assert.equal(contractTermLabel(60), '5년');
});

// # 2026-11-13 | 전체 선택은 초기 기본 기간 자동 선택과 구분
 test('전체 약정기간은 기본값 옵션이 켜져 있어도 특정 기간으로 바뀌지 않음', () => {
  assert.equal(selectedReservedTerm([12, 36], 'all', true), null);
  assert.equal(selectedReservedTerm([6, 18], 'all', true), null);
  assert.equal(selectedReservedTerm([12, 36], undefined, true), 12);
});
