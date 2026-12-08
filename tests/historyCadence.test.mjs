import test from 'node:test';
import assert from 'node:assert/strict';
import { historyCadence, historyPath, historyGaps } from '../src/utils/historyCadence.js';
import { historyPlotWindow } from '../src/utils/historyPeriod.js';
import { build } from 'esbuild';
const compiled = await build({ entryPoints: ['src/services/priceApi.js'], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent' });
const { createPriceApi } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);

test('실제 상품 이력은 daily·Asia/Seoul을 전송하고 서버의 한국 날짜를 재변환하지 않음', async () => {
  let requested;
  const cadence = historyCadence('api');
  const api = createPriceApi({ mode: 'api', baseUrl: 'http://localhost/api/v1/prices', fetchImpl: async url => {
    requested = new URL(url);
    return new Response(JSON.stringify({ success: true, data: { unit: 'USD/GPU-hour', snapshot_date: '2026-11-16', rows: [
      { date: '2026-11-16', billing_type: 'spot', contract_months: null, min_price: 4.08, median_price: 4.08, max_price: 4.08, provider_count: 1, offering_count: 1 },
    ] } }), { headers: { 'Content-Type': 'application/json' } });
  } });
  const result = await api('history', { gpu_model: 'B300', offering_id: 'a/b', interval: cadence.interval, tz: cadence.timeZone, period_months: 3, billing_type: 'all' });
  assert.equal(requested.searchParams.get('interval'), 'daily');
  assert.equal(requested.searchParams.get('tz'), 'Asia/Seoul');
  assert.equal(requested.searchParams.get('offering_id'), 'a/b');
  assert.equal(result.snapshotDate, '2026-11-16');
  assert.equal(result.rows[0].date, '2026-11-16');
  assert.equal(result.rows[0].median_price, 4.08);
  assert.equal(historyCadence('demo').interval, 'weekly');
  assert.equal(historyCadence('demo').timeZone, 'UTC');
});

test('일별 기간은 월요일까지 넓히지 않고, 상품별 기준일·월말·결측을 보존', () => {
  const lines = [
    { id: 'market', snapshotDate: '2026-03-31', rows: [{ date: '2026-02-27' }, { date: '2026-02-28' }, { date: '2026-03-31' }] },
    { id: 'older', snapshotDate: '2026-02-16', rows: [{ date: '2026-01-15' }, { date: '2026-01-16' }, { date: '2026-02-16' }] },
  ];
  const actual = historyPlotWindow(lines, '2026-03-31', 1, 'daily');
  assert.deepEqual(actual.lines[0].rows.map(row => row.date), ['2026-02-28', '2026-03-31']);
  assert.deepEqual(actual.lines[1].rows.map(row => row.date), ['2026-01-16', '2026-02-16']);
  assert.equal(actual.rows.length, 4);
});

test('일별 결측일에는 선을 끊고 같은 가격의 실제 관측은 유지, 주간 표본은 기존 연결 유지', () => {
  const rows = ['2026-11-16', '2026-11-17', '2026-11-19'].map(date => ({ date, median_price: 4 }));
  const x = date => Number(date.slice(-2));
  assert.equal(historyPath(rows, x, value => value, 'daily'), 'M16,4 L17,4 M19,4');
  assert.equal(rows.length, 3);
  assert.equal(historyPath(rows, x, value => value, 'weekly'), 'M16,4 L17,4 L19,4');
  assert.equal(historyPath([], x, value => value, 'daily'), '');
});
test('누락 연결은 실제 앞뒤 관측만 참조하고 중간 가격이나 관측점을 생성하지 않는다',()=>{
 const rows=[{date:'2026-11-25',median_price:6.4},{date:'2026-11-29',median_price:6.95},{date:'2026-11-30',median_price:6.95}];
 const before=JSON.stringify(rows),gaps=historyGaps(rows,'daily');
 assert.equal(gaps.length,1);assert.equal(gaps[0].before,rows[0]);assert.equal(gaps[0].after,rows[1]);
 assert.equal(gaps[0].firstMissing,'2026-11-26');assert.equal(gaps[0].lastMissing,'2026-11-28');
 assert.equal(JSON.stringify(rows),before);assert.equal(historyGaps(rows,'weekly').length,0);
 assert.equal(historyGaps([{date:'2026-11-25',median_price:null},rows[1]],'daily').length,0);
 assert.deepEqual(historyGaps([],'daily'),[]);
});
