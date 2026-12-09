import test from 'node:test';
import assert from 'node:assert/strict';
import { agentSourceTime } from '../src/utils/agentSourceTime.js';

test('출처 시각을 한국 시간으로 변환하고 원래 시각을 time 속성용으로 보존한다', () => {
  assert.deepEqual(agentSourceTime('2026-12-09T05:30:42.123456Z'), {
    dateTime: '2026-12-09T05:30:42.123456Z', label: '2026.12.09 14:30 (한국 시간)',
  });
  assert.equal(agentSourceTime('2026-12-09T14:30:42+09:00').label, '2026.12.09 14:30 (한국 시간)');
  assert.equal(agentSourceTime('2026-12-09T00:30:42-05:00').label, '2026.12.09 14:30 (한국 시간)');
});
test('한국 시간 자정과 날짜가 바뀌는 시각도 정확히 표시한다', () => {
  assert.equal(agentSourceTime('2026-12-08T15:00:00Z').label, '2026.12.09 00:00 (한국 시간)');
  assert.equal(agentSourceTime('2026-12-31T18:05:00Z').label, '2027.01.01 03:05 (한국 시간)');
});
test('날짜만 있으면 날짜만 표시하고 시간이나 시간대를 덧붙이지 않는다', () => {
  assert.deepEqual(agentSourceTime('2026-12-09'), { dateTime: '2026-12-09', label: '2026.12.09' });
  assert.equal(agentSourceTime('2024-02-29').label, '2024.02.29');
});
test('없거나 잘못된 시각과 시간대 없는 시각은 표시하지 않는다', () => {
  for (const value of [null, undefined, '', ' ', 0, {}, 'invalid', '2026-02-29',
    '2026-02-30T05:30:00Z', '2026-13-09', '2026-12-09T05:30:00', '2026-12-09T99:30:00Z']) {
    assert.equal(agentSourceTime(value), null);
  }
});
