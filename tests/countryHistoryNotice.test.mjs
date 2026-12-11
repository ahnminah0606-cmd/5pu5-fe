import test from 'node:test';
import assert from 'node:assert/strict';
import { countryHistoryEmptyReason, countryHistoryDivider, historyKindHasData } from '../src/utils/countryHistoryNotice.js';

test('공개하지 않는 상품과 필터 조건으로 빈 경우를 구분하고 알 수 없으면 추측하지 않는다', () => {
  const custom = [{ configurations: [{ billing_type: 'custom' }] }];
  const priced = [{ configurations: [{ billing_type: 'reserved' }] }];
  assert.match(countryHistoryEmptyReason({ providers: custom, status: 'success', excludeOutOfStock: true, selectedTerm: null }), /공개하지 않아/);
  assert.match(countryHistoryEmptyReason({ providers: priced, status: 'success', excludeOutOfStock: true, selectedTerm: null }), /재고 있는 상품만/);
  assert.equal(countryHistoryEmptyReason({ providers: priced, status: 'success', excludeOutOfStock: false, selectedTerm: null }), '');
  assert.equal(countryHistoryEmptyReason({ providers: [], status: 'success', excludeOutOfStock: true, selectedTerm: null }), '');
  assert.equal(countryHistoryEmptyReason({ providers: custom, status: 'error', excludeOutOfStock: true, selectedTerm: null }), '');
});

test('전체 국가만 외부 집계 경계를 표시하고 실제 행이 있는 유형만 활성화한다', () => {
  assert.deepEqual(countryHistoryDivider('KR', '2026-11-24'), {dividerDate: null, joinExternal: false});
  assert.deepEqual(countryHistoryDivider('all', '2026-11-24'), {dividerDate: '2026-11-24', joinExternal: true});
  const rows = [{billing_type:'ON_DEMAND'}], external = [{key:'SPOT', rows:[{date:'2026-11-23'}]}];
  assert.equal(historyKindHasData('ON_DEMAND', rows, external), true);
  assert.equal(historyKindHasData('SPOT', rows, external), true);
  assert.equal(historyKindHasData('RESERVATION', rows, external), false);
});
