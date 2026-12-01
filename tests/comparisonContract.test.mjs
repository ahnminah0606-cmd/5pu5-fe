import test from 'node:test';
import assert from 'node:assert/strict';
import { comparisonContract, comparisonContractsDiffer } from '../src/utils/comparisonContract.js';
const contract = (billing_type, contract_months = null) => comparisonContract({ billing_type, contract_months });
test('계약 유형과 실제 기간을 표시하고 연 단위로 정리한다', () => {
  assert.equal(contract('on_demand').label, 'On-Demand · 약정 없음');
  assert.equal(contract('reserved', 12).label, 'Reserved · 1년 약정');
  assert.equal(contract('reserved', 36).label, 'Reserved · 3년 약정');
  assert.equal(contract('reserved', 6).label, 'Reserved · 6개월 약정');
});
test('같은 조건은 강조하지 않고 유형과 약정 기간 차이를 구분한다', () => {
  assert.equal(comparisonContractsDiffer([contract('reserved', 12), contract('reserved', 12)]), false);
  assert.equal(comparisonContractsDiffer([contract('on_demand'), contract('reserved', 12)]), true);
  assert.equal(comparisonContractsDiffer([contract('reserved', 12), contract('reserved', 36)]), true);
});
test('미조회와 미확인 약정 기간을 차이로 추정하지 않는다', () => {
  assert.equal(comparisonContract(null).label, '계약 조건 미확인');
  assert.equal(contract('reserved').label, 'Reserved · 약정 기간 미확인');
  assert.equal(comparisonContractsDiffer([contract('on_demand'), comparisonContract(null), contract('reserved')]), false);
  assert.equal(comparisonContractsDiffer([]), false);
});
