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

// # 2026-11-13 | 국가 코드의 대소문자를 보존하고 이전 고정 리전 선택은 초기화
 test('005 국가 코드는 그대로 유지, 응답에 없는 us-east는 전체로 초기화', () => {
  const countries = { ...metadata, regions: [{ code: 'US', label: 'United States' }, { code: 'DE', label: 'Germany' }] };
  assert.equal(filtersFromMetadata(countries, { region: 'US' }).region, 'US');
  assert.equal(filtersFromMetadata(countries, { region: 'DE' }).region, 'DE');
  assert.equal(filtersFromMetadata(countries, { region: 'us-east' }).region, 'all');
});

test('국내·국외 및 다른 모델에서 고른 국가를 메타데이터가 달라도 유지', () => {
  assert.equal(filtersFromMetadata(metadata, { region: 'KR' }).region, 'KR');
  assert.equal(filtersFromMetadata(metadata, { region: 'overseas' }).region, 'overseas');
  assert.equal(filtersFromMetadata(metadata, { region: 'US' }).region, 'US');
});

// # 2026-11-13 | 기존 기본 72장/50달러를 새 데이터의 필터 제한으로 적용하지 않음
 test('서버 범위가 커지면 이전 기본 범위도 새 전체 범위로 갱신', () => {
  const expanded = { ...metadata, ranges: { gpu_count: { min: 1, max: 128 }, price: { min: 0, max: 200 }, memory_gb: null } };
  const legacy = filtersFromMetadata(expanded, { gpuCount: [1, 72], price: [0, 50] });
  assert.deepEqual(legacy.gpuCount, [1, 128]);
  assert.deepEqual(legacy.price, [0, 200]);
  const previous = { ranges: { gpu_count: { min: 1, max: 8 }, price: { min: 2, max: 20 } }, gpuCount: [1, 8], price: [2, 20] };
  assert.deepEqual(filtersFromMetadata(expanded, previous).gpuCount, [1, 128]);
  assert.deepEqual(filtersFromMetadata(expanded, previous).price, [0, 200]);
  assert.deepEqual(filtersFromMetadata(expanded, { ...previous, gpuCount: [2, 4], price: [3, 10] }).price, [3, 10]);
});

test('한쪽만 변경했다면 반대쪽 기본 경계는 새 서버 범위로 복원', () => {
  const expanded = { ...metadata, ranges: { gpu_count: { min: 1, max: 128 }, price: { min: 0, max: 200 }, memory_gb: null } };
  const result = filtersFromMetadata(expanded, { ranges: { gpu_count: { min: 1, max: 72 }, price: { min: 0, max: 50 } }, gpuCount: [2, 72], price: [0, 20] });
  assert.deepEqual(result.gpuCount, [2, 128]);
  assert.deepEqual(result.price, [0, 20]);
});

// # 2026-11-13 | 전체는 서버 계약 유형이 아닌 FE 조회 옵션. 저장·재열기 시 개별 계약으로 바뀌지 않음
 test('전체 계약 선택을 유지하며 기간 제한은 생략', () => {
  const result = filtersFromMetadata(metadata, { billingType: 'all', contractMonths: '36' });
  assert.equal(result.billingType, 'all');
  assert.equal(result.contractMonths, 'all');
  assert.equal(filtersFromMetadata({ ...metadata, billing_types: [] }).billingType, 'all');
});
