import test from 'node:test';
import assert from 'node:assert/strict';
import { createCostDraft, monthlyCostTotal } from '../src/utils/costDraft.js';

test('미입력 월 운영비는 0원이 아니며, 명시한 0원은 합계 0원으로 표시', () => {
  assert.equal(monthlyCostTotal(createCostDraft()), null);
  assert.equal(monthlyCostTotal({ ...createCostDraft(), facility: '0' }), 0);
});
test('청구서 및 별도 운영비 입력만 합산하고 GPU 취득가는 월 운영비에 섞지 않음', () => {
  assert.equal(monthlyCostTotal({ ...createCostDraft(), facility: '20000', network: '5000.5', labor: '3000', purchasePrice: '40000000' }), 28000.5);
});
test('음수·비숫자·범위 초과는 월 운영비 합계로 표시하지 않음', () => {
  for (const value of ['-1', 'abc', 'Infinity']) {
    assert.equal(monthlyCostTotal({ ...createCostDraft(), facility: '100', network: value }), null);
  }
  assert.equal(monthlyCostTotal({ ...createCostDraft(), facility: '1e308', network: '1e308' }), null);
});
