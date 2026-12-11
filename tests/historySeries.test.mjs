// # 2026-11-13 | 전체 기간 응답을 합산하거나 같은 날짜의 다른 약정을 한 선으로 연결하지 않음
import test from 'node:test';
import assert from 'node:assert/strict';
import { historySeries, marketHistorySeries } from '../src/utils/historySeries.js';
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

// 2026-12-09 | 외부 주간 시장 추이(BE #140) 선: 우리 수집 선과 id가 겹치지 않고 출처·USD를 싣는다
const source = { name: 'GetDeploying', license: 'CC BY 4.0', license_url: null, dataset_url: null, note: null };
const market = { currency: 'USD', latest_date: '2026-11-30', source, rows: [
  { date: '2026-11-30', billing_type: 'ON_DEMAND', reservation_months: null, median_price: 5.2 },
  { date: '2026-11-23', billing_type: 'ON_DEMAND', reservation_months: null, median_price: 5.1 },
  { date: '2026-11-23', billing_type: 'RESERVATION', reservation_months: 12, median_price: 3.4 },
  { date: '2026-11-23', billing_type: 'RESERVATION', reservation_months: 36, median_price: 2.9 }] };
test('외부 주간 추이는 external 선으로 만들고 날짜순·출처·USD를 유지한다', () => {
  const lines = marketHistorySeries(kinds, market);
  assert.deepEqual(lines.map(line => line.id), ['external:ON_DEMAND', 'external:RESERVATION:12', 'external:RESERVATION:36']);
  assert.ok(lines.every(line => line.external && line.interval === 'weekly' && line.currency === 'USD' && line.source === source));
  assert.equal(lines[0].label, 'GetDeploying 주간 · On-Demand');
  assert.deepEqual(lines[0].rows.map(row => row.date), ['2026-11-23', '2026-11-30']);
  assert.equal(lines.some(line => line.key === 'SPOT'), false, '행이 없는 계약은 선을 만들지 않는다');
});
test('외부 주간 추이는 고른 약정만 남기고 출처가 없으면(데모) 선을 만들지 않는다', () => {
  assert.deepEqual(marketHistorySeries(kinds, market, 12).map(line => line.id), ['external:ON_DEMAND', 'external:RESERVATION:12']);
  assert.deepEqual(marketHistorySeries(kinds, { ...market, source: null }), []);
  assert.deepEqual(marketHistorySeries(kinds, null), []);
});


test('대표 약정은 최신 관측일의 상품 수가 가장 많은 기간이며 동수면 짧은 기간이다', async () => {
  const { representativeReservedTerm } = await import('../src/utils/historySeries.js');
  const row = (date, term, count) => ({date, billing_type:'RESERVATION', reservation_months:term, offering_count:count});
  assert.equal(representativeReservedTerm([row('2026-12-01',12,100), row('2026-12-02',36,8), row('2026-12-02',12,8)]),12);
  assert.equal(representativeReservedTerm([row('2026-12-02',12,3),row('2026-12-02',36,7)]),36);
  assert.equal(representativeReservedTerm([]),null);
});
