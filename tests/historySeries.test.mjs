// # 2026-11-13 | 전체 기간 응답을 합산하거나 같은 날짜의 다른 약정을 한 선으로 연결하지 않음
import test from 'node:test';
import assert from 'node:assert/strict';
import { historySeries } from '../src/utils/historySeries.js';
const kinds = [{ key: 'ON_DEMAND', label: 'On-Demand' }, { key: 'SPOT', label: 'Spot' }, { key: 'RESERVATION', label: 'Reserved' }];
test('동일 주차 Reserved 12·36·미확인 기간은 각각 독립된 시계열과 이름 유지', () => {
  const rows = [12, 36, null].flatMap(term => ['2026-11-09', '2026-11-02'].map(date => ({ date, billing_type: 'RESERVATION', reservation_months: term, median_price: term ?? 4 })));
  const result = historySeries(kinds, rows).filter(series => series.key === 'RESERVATION');
  assert.equal(result.length, 3);
  assert.equal(new Set(result.map(series => series.id)).size, 3);
  for (const series of result) {
    assert.equal(new Set(series.rows.map(row => row.reservation_months)).size, 1);
    assert.deepEqual(series.rows.map(row => row.date), ['2026-11-02', '2026-11-09']);
  }
  assert.match(result[2].label, /미확인/);
});
test('한 주 한 행도 제거·추정하지 않으며 빈 데이터는 선을 생성하지 않음', () => {
  const row = { date: '2026-11-09', billing_type: 'ON_DEMAND', median_price: 0 };
  assert.deepEqual(historySeries(kinds, [row])[0].rows, [row]);
  assert.equal(historySeries(kinds, []).flatMap(series => series.rows).length, 0);
});
