// # 2026-11-13 | 더보기 표시 수가 아닌 전체 PRICE-003 응답의 상품 구성 합계 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { providerCounts } from '../src/utils/providerCounts.js';
test('빈 응답은 사업자·상품 구성 모두 0', () => {
  assert.deepEqual(providerCounts([]), { providers: 0, configurations: 0 });
});
test('10개 표시 제한과 무관하게 전체 사업자와 구성 집계, 구성 없는 사업자도 보존', () => {
  const providers = Array.from({ length: 12 }, (_, index) => ({ configurations: Array(index % 3).fill({}) }));
  assert.deepEqual(providerCounts(providers), { providers: 12, configurations: 12 });
});
