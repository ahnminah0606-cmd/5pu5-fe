import test from 'node:test';
import assert from 'node:assert/strict';
import { createCostDraft, monthlyCostTotal, billingHoursError, normalizeCostInput } from '../src/utils/costDraft.js';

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


test('월 시간의 범위·소수 자릿수를 검증하고 합계에는 포함하지 않는다', () => {
  for (const value of ['', '0', '-1', '744.01', '720.001', 'abc']) assert.ok(billingHoursError(value));
  for (const value of ['0.01', '720', '730.25', '744']) assert.equal(billingHoursError(value), '');
  assert.equal(monthlyCostTotal({ ...createCostDraft(), facility: '100', billingHours: '744' }), 100);
});
test('전송 전 입력 정규화에서 퍼센트는 비율로 바꾸고 빈 비용과 0원을 구분한다', () => {
  const draft = { ...createCostDraft(), model: 'B300', billingHours: '744', network: '0',
    gpuCount: '24', purchasePrice: '40000000', lifetimeMonths: '48', availability: '98',
    utilization: '70', margin: '30', exchangeRate: '1400' };
  const parsed = normalizeCostInput(draft);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.values.availability, .98);
  assert.equal(parsed.values.utilization, .7);
  assert.equal(parsed.values.margin, .3);
  assert.equal(parsed.values.network, 0);
  assert.equal('facility' in parsed.values, false);
  assert.ok(normalizeCostInput({ ...draft, network: '' }).errors.monthlyCosts);
  assert.ok(normalizeCostInput({ ...draft, network: '-1' }).errors.network);
  assert.ok(normalizeCostInput({ ...draft, billingHours: '745' }).errors.billingHours);
  assert.equal(draft.availability, '98');
});
