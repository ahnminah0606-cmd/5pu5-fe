// # 2026-11-11 | 달력월·월말·윤년·주간 집계 경계 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { historyPeriodStart, utcWeekStart } from '../src/utils/historyPeriod.js';

const date = time => new Date(time).toISOString().slice(0, 10);
test('3개월은 90일이 아니라 달력 기준으로 계산', () => {
  assert.equal(date(historyPeriodStart(Date.parse('2026-11-10'), 3)), '2026-08-10');
});
test('월말과 윤년은 대상 월의 마지막 날로 보정', () => {
  assert.equal(date(historyPeriodStart(Date.parse('2026-03-31'), 1)), '2026-02-28');
  assert.equal(date(historyPeriodStart(Date.parse('2024-03-31'), 1)), '2024-02-29');
  assert.equal(date(historyPeriodStart(Date.parse('2024-02-29'), 12)), '2023-02-28');
});
test('연도 경계를 넘어 조회', () => {
  assert.equal(date(historyPeriodStart(Date.parse('2026-01-10'), 6)), '2025-07-10');
});
test('기간 시작일이 속한 UTC 월요일을 보존', () => {
  assert.equal(date(utcWeekStart(Date.parse('2026-08-12'))), '2026-08-10');
  assert.equal(date(utcWeekStart(Date.parse('2026-08-10'))), '2026-08-10');
  assert.equal(date(utcWeekStart(Date.parse('2026-08-16'))), '2026-08-10');
});

// 상품과 시장의 최신 관측일이 다를 때 공통 최신일로 오래된 상품 기록을 잘라내지 않는다.
test('상품별 snapshot_date로 조회 기간을 유지하고 공통 축에 포함', async () => {
  const { historyPlotWindow } = await import('../src/utils/historyPeriod.js');
  const input = [
    { id: 'market', snapshotDate: '2026-11-12', rows: [{ date: '2026-11-09' }] },
    { id: 'favorite', snapshotDate: '2026-05-12', rows: [{ date: '2026-02-09' }, { date: '2026-03-02' }, { date: '2026-05-11' }] },
  ];
  const result = historyPlotWindow(input, '2026-11-12', 3);
  assert.deepEqual(result.lines[1].rows, input[1].rows);
  assert.equal(result.end, Date.parse('2026-11-12T00:00Z'));
  assert.equal(result.start, Date.parse('2026-02-09T00:00Z'));
  assert.equal(result.rows.length, 4);
});
