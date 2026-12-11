import test from 'node:test';
import assert from 'node:assert/strict';
import { chartPriceSeries, chartPriceOffer, formatChartPrice, chartDisplayCeiling } from '../src/utils/chartCurrency.js';
test('chart conversion scales complete price bands and current offers without touching source responses', () => {
 const source=[{id:'a',offer:{price:5},rows:[{date:'2026-11-30',min_price:0,median_price:5,max_price:10,p25_price:null,provider_count:2}]}];
 const previous=structuredClone(source);
 const converted=chartPriceSeries(source,1440);
 assert.equal(converted[0].rows[0].median_price,7200);
 assert.equal(converted[0].rows[0].max_price,14400);
 assert.equal(converted[0].rows[0].min_price,0);
 assert.equal(converted[0].rows[0].p25_price,null);
 assert.equal(converted[0].rows[0].provider_count,2);
 assert.equal(converted[0].offer.price,7200);
 assert.deepEqual(source,previous);
 assert.equal(chartPriceOffer({price:null},1440).price,null);
 assert.deepEqual(chartPriceSeries(source,1),source);
});
test('currency labels distinguish KRW, USD, zero and missing values', () => {
 assert.equal(formatChartPrice(7200,'KRW'),'₩7,200');
 assert.equal(formatChartPrice(7200.8,'KRW'),'₩7,201');
 assert.equal(formatChartPrice(5,'USD'),'$5.00');
 assert.equal(formatChartPrice(5,'USD',true),'$5.0');
 assert.equal(formatChartPrice(0,'KRW'),'₩0');
 assert.equal(formatChartPrice(null,'KRW'),'미제공');
});

test('수집 원화 미제공은 0원이나 기본 환율로 변환하지 않는다',()=>{
 const rows=[{rows:[{date:'2026-11-30',min_price:0,median_price:5,max_price:10}],offer:{price:5}}];
 const result=chartPriceSeries(rows,null);
 assert.equal(result[0].rows[0].min_price,null);
 assert.equal(result[0].rows[0].median_price,null);
 assert.equal(result[0].offer.price,null);
 assert.equal(rows[0].rows[0].median_price,5);
});

test('currency switches preserve normalized line and tick positions including current offers', () => {
 const rows=[{median_price:7.89},{median_price:9.15}];
 const current=[{price:11.9}];
 for(const offers of [[],current]) {
  const usd=chartDisplayCeiling(rows,offers);
  const krw=chartDisplayCeiling(rows,offers,1440);
  assert.equal(krw,usd*1440);
  for(const price of [0,7.89,9.15,11.9]) assert.ok(Math.abs(price/usd-price*1440/krw)<1e-12);
 }
 assert.equal(chartDisplayCeiling(rows,[],1440),14400);
});

test('표시된 최저가와 최고가가 같으면 가격을 한 번만 표시한다', async () => {
  const { formatChartPriceRange } = await import('../src/utils/chartCurrency.js');
  assert.equal(formatChartPriceRange(9.091, 9.094, 'USD'), '$9.09');
  assert.equal(formatChartPriceRange(12000, 12000, 'KRW'), '₩12,000');
  assert.equal(formatChartPriceRange(5.42, 18.8, 'USD'), '$5.42 – $18.80');
});
