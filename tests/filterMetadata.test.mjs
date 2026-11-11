// # 2026-11-11 | 모델별 범위와 선택값 초기화 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { filtersFromMetadata } from '../src/utils/filterMetadata.js';
const metadata = { regions: [{ code: 'eu' }], providers: [{ id: 'one' }], billing_types: [{ code: 'reserved', contract_months: [36] }],
  ranges: { gpu_count: { min: 2, max: 8 }, price: { min: 1, max: 12 }, memory_gb: null } };
test('초기화는 서버 범위, 유효하지 않은 선택은 초기화', () => {
  const result = filtersFromMetadata(metadata, { region: 'us', provider: 'missing', billingType: 'spot', contractMonths: '12', gpuCount: [1, 72], price: [0, 50] });
  assert.deepEqual(result.gpuCount, [2, 8]);
  assert.deepEqual(result.price, [1, 12]);
  assert.equal(result.memory, null);
  assert.equal(result.region, 'all');
  assert.equal(result.provider, 'all');
  assert.equal(result.billingType, 'reserved');
  assert.equal(result.contractMonths, 'all');
});
test('유효한 조건은 유지하고 단일 범위·빈 범위를 수용', () => {
  const selected = filtersFromMetadata(metadata, { region: 'eu', provider: 'one', billingType: 'reserved', contractMonths: '36', gpuCount: [3, 6] });
  assert.equal(selected.provider, 'one');
  assert.equal(selected.contractMonths, '36');
  assert.deepEqual(selected.gpuCount, [3, 6]);
  assert.deepEqual(filtersFromMetadata({ ...metadata, ranges: { ...metadata.ranges, gpu_count: { min: 8, max: 8 } } }).gpuCount, [8, 8]);
  assert.equal(filtersFromMetadata({ regions: [], providers: [], billing_types: [], ranges: { gpu_count: null, price: null, memory_gb: null } }).gpuCount, null);
});
