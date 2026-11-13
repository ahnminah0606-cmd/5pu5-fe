// # 2026-11-13 | null 라벨의 국가명 표시와 서버 코드 보존
import test from 'node:test';
import assert from 'node:assert/strict';
import { regionLabel } from '../src/utils/regionLabel.js';
test('이름 없으면 한국어 국가명 생성, 제공 이름은 유지', () => {
  assert.equal(regionLabel('US', null), '미국');
  assert.equal(regionLabel('KR', ''), '대한민국');
  assert.equal(regionLabel('DE', '  '), '독일');
  assert.equal(regionLabel('US', 'United States'), 'United States');
});
test('국가 코드가 아닌 값도 오류 없이 코드 자체 표시', () => {
  assert.equal(regionLabel('us-east', null), 'us-east');
});
