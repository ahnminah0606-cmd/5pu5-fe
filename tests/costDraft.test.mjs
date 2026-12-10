import test from 'node:test';
import assert from 'node:assert/strict';
import { createCostDraft, fillCostExampleValues, createPrefilledCostDraft, costExampleValues, enteredCostDraft, monthlyCostTotal, billingHoursError, normalizeCostInput } from '../src/utils/costDraft.js';
import { costCalculateRequest, costSaveRequest } from '../src/utils/costRequest.js';

test('초기 예시값은 편집 가능한 별도 객체이며 추가 비용을 0원이나 청구서 원본으로 보충하지 않는다', () => {
  const draft = { ...createPrefilledCostDraft(), exchangeRate: '1440' };
  assert.equal(createPrefilledCostDraft().exchangeRate, '', '환율은 예시를 두지 않는다(BE 환율이나 직접 입력)');
  assert.equal(monthlyCostTotal(draft), 25340000);
  assert.equal(draft.billingHours, '744');
  for (const key of ['labor', 'license', 'maintenance']) assert.equal(draft[key], '');
  const parsed = costCalculateRequest({ ...draft, model: 'B300' });
  assert.equal(parsed.valid, true);
  assert.equal(parsed.input.availability_rate, .98);
  assert.equal(parsed.input.paid_utilization_rate, .7);
  assert.equal(parsed.input.target_margin_rate, .3);
  assert.equal(parsed.input.fx_krw_per_usd, 1440);
  assert.equal('labor_krw' in parsed.input.monthly_opex, false);
  assert.equal('bill' in costSaveRequest(parsed.input), false);
  draft.facility = '0';
  assert.equal(createPrefilledCostDraft().facility, '20000000');
  assert.equal(costCalculateRequest({ ...draft, model: 'B300', labor: '0' }).input.monthly_opex.labor_krw, 0);
  assert.equal(monthlyCostTotal(createCostDraft()), null);
});

test('미입력 월 운영비는 0원이 아니며, 명시한 0원은 합계 0원으로 표시', () => {
  assert.equal(monthlyCostTotal(createCostDraft()), null);
  assert.equal(monthlyCostTotal({ ...createCostDraft(), facility: '0' }), 0);
});
test('회색 예시 운영비는 합계와 API 요청에서 제외하고 실제 입력 및 0원만 반영한다', () => {
  const draft = { ...createPrefilledCostDraft(), model: 'B300', exchangeRate: '1440' };
  const preset = new Set(Object.keys(costExampleValues));
  assert.equal(monthlyCostTotal(enteredCostDraft(draft, preset)), null);
  assert.equal(costCalculateRequest(enteredCostDraft(draft, preset)).valid, false);
  preset.delete('network');
  const input = enteredCostDraft({ ...draft, network: '0' }, preset);
  assert.equal(monthlyCostTotal(input), 0);
  assert.deepEqual(costCalculateRequest(input).input.monthly_opex, { network_krw: 0 });
  assert.equal(monthlyCostTotal(enteredCostDraft({ ...draft, network: '1000' }, preset)), 1000);
  for (const key of ['facility', 'operations', 'usage']) preset.delete(key);
  assert.equal(monthlyCostTotal(enteredCostDraft(draft, preset)), 25340000);
  assert.equal(draft.facility, '20000000');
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

test('예시 운영 조건을 유지한 저장은 계산에 사용한 값과 실제 입력 운영비만 기록한다', () => {
  const draft = { ...createPrefilledCostDraft(), model: 'B300', facility: '1500', exchangeRate: '1440' };
  const presets = new Set(Object.keys(costExampleValues));
  presets.delete('facility');
  const calculated = costCalculateRequest(enteredCostDraft(draft, presets));
  assert.equal(calculated.valid, true);
  const saved = costSaveRequest(calculated.input, { label: '기본 운영 조건 확인', strategy: 'balanced' });
  assert.deepEqual(saved.monthly_opex, { facility_krw: 1500 });
  assert.equal(saved.gpu_count, 24);
  assert.equal(saved.unit_price_krw, 40000000);
  assert.equal(saved.useful_life_months, 48);
  assert.equal(saved.availability_rate, .98);
  assert.equal(saved.paid_utilization_rate, .7);
  assert.equal(saved.target_margin_rate, .3);
  assert.equal(saved.billing_hours, 744);
  assert.equal(saved.fx_krw_per_usd, 1440);
  assert.equal('bill' in saved, false);
  draft.gpuCount = '99'; draft.facility = '9999';
  assert.equal(saved.gpu_count, 24);
  assert.deepEqual(saved.monthly_opex, { facility_krw: 1500 });
});

test('명시적 예시 채우기는 빈칸만 채우며 0·수정값·실제 환율을 보존한다', () => {
  const draft = { ...createCostDraft(), model: 'H100', facility: '0', gpuCount: '8', exchangeRate: '1320' };
  const filled = fillCostExampleValues(draft);
  assert.equal(filled.facility, '0');
  assert.equal(filled.gpuCount, '8');
  assert.equal(filled.exchangeRate, '1320');
  assert.equal(filled.model, 'H100');
  assert.equal(filled.purchasePrice, costExampleValues.purchasePrice);
  assert.equal(filled.labor, '');
  assert.equal(draft.purchasePrice, '');
  assert.equal(fillCostExampleValues(createCostDraft()).exchangeRate, '');
});
