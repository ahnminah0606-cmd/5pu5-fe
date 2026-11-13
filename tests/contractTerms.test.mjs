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
