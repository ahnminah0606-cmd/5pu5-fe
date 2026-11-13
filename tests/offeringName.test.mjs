// # 2026-11-13 | 표시 이름에 수량·용량을 섞지 않고 모델명만 대체
import test from 'node:test';
import assert from 'node:assert/strict';
import { offeringName } from '../src/utils/offeringName.js';
test('이름 없는 상품은 모델명, 원래 이름이 있으면 그대로 표시', () => {
  assert.equal(offeringName(null, 'H100'), 'H100');
  assert.equal(offeringName('', 'B300'), 'B300');
  assert.equal(offeringName('  ', 'H200'), 'H200');
  assert.equal(offeringName('Secure Cloud', 'H100'), 'Secure Cloud');
});
