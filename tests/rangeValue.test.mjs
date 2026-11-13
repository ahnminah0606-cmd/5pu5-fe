// # 2026-11-13 | 서버 경계를 반올림하여 기본 범위를 의도치 않게 좁히는 회귀 방지
import test from 'node:test';
import assert from 'node:assert/strict';
import { rangeValue } from '../src/utils/rangeValue.js';
test('서버 경계의 소수 자릿수 유지 및 범위 밖 입력 제한', () => {
  assert.equal(rangeValue('4.085', 4.085, 25.405, .01), 4.085);
  assert.equal(rangeValue('25.405', 4.085, 25.405, .01), 25.405);
  assert.equal(rangeValue('-1', 4.085, 25.405, .01), 4.085);
  assert.equal(rangeValue('99', 4.085, 25.405, .01), 25.405);
});
test('가격과 수량의 조절 단위 유지, 입력 중 빈 값은 적용하지 않음', () => {
  assert.equal(rangeValue('19.46', 4.085, 25.405, .01), 19.46);
  assert.equal(rangeValue('7.4', 1, 256, 1), 7);
  assert.equal(rangeValue('', 0, 100, .01), null);
  assert.equal(rangeValue('invalid', 0, 100, .01), null);
});
