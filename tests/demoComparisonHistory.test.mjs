import test from 'node:test';
import assert from 'node:assert/strict';
import { demoComparisonHistories, demoComparisonSnapshot } from '../src/utils/demoComparisonHistory.js';
import { historyPeriodStart, utcWeekStart } from '../src/utils/historyPeriod.js';
const target = { model: 'B300', offeringId: 'example-one' };
const current = { ...target, key: 'ON_DEMAND', price: 7.1, contractMonths: null };

test('시연 이력은 기간을 바꿔도 겹치는 주의 값과 마지막 현재 가격을 유지', () => {
  const all = demoComparisonHistories([target], [current], 12)[0].data;
  assert.equal(all.snapshotDate, demoComparisonSnapshot);
  assert.equal(all.rows.at(-1).median_price, current.price);
  assert.ok(new Set(all.rows.map(row => row.median_price)).size > 1);
  for (const months of [1, 3, 6, 12]) {
    const rows = demoComparisonHistories([target], [current], months)[0].data.rows;
    const cutoff = utcWeekStart(historyPeriodStart(Date.parse(`${demoComparisonSnapshot}T00:00:00Z`), months));
    assert.deepEqual(rows, all.rows.filter(row => Date.parse(`${row.date}T00:00:00Z`) >= cutoff));
    assert.ok(rows.every(row => new Date(`${row.date}T00:00:00Z`).getUTCDay() === 1));
  }
});
test('상품 ID마다 독립적인 시연 곡선이고 가격이 없는 상품·협의가에는 선을 만들지 않음', () => {
  const other = { ...target, offeringId: 'example-two' };
  const results = demoComparisonHistories([target, other], [current, { ...current, ...other }], 3);
  assert.notDeepEqual(results[0].data.rows, results[1].data.rows);
  assert.deepEqual(demoComparisonHistories([target], [], 3)[0].data, { rows: [], snapshotDate: null });
  assert.deepEqual(demoComparisonHistories([target], [{ ...current, key: 'CUSTOM' }], 3)[0].data.rows, []);
  assert.ok(demoComparisonHistories([target], [{ ...current, price: 0 }], 3)[0].data.rows.every(row => row.median_price === 0));
});
