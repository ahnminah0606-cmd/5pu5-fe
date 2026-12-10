import test from 'node:test';
import assert from 'node:assert/strict';
import { configurationPrice,displayPrice,currencyQuery } from '../src/utils/priceCurrency.js';
test('currency-specific values preserve zero and null without mutating USD source',()=>{
  const row={currency:'KRW',normalized_price_per_gpu_hour:null,normalized_price_usd_per_gpu_hour:2.5};
  assert.equal(configurationPrice(row),null);assert.equal(configurationPrice({...row,normalized_price_per_gpu_hour:0}),0);
  assert.equal(configurationPrice({normalized_price_usd_per_gpu_hour:2.5}),2.5);
  assert.equal(configurationPrice({normalized_price_usd_per_gpu_hour:2.5},'KRW'),null);
  assert.equal(displayPrice(3334.25,'KRW'),'₩3,334');assert.equal(displayPrice(null,'KRW'),'원화 없음');
});
test('currency is excluded from models and collection status and respects explicit USD scope',()=>{
  assert.deepEqual(currencyQuery('models',{currency:'KRW'},'KRW'),{});
  assert.deepEqual(currencyQuery('collectionStatus',{currency:'KRW',days:7},'KRW'),{days:7});
  assert.equal(currencyQuery('summary',{},'KRW').currency,'KRW');
  assert.equal(currencyQuery('offering',{currency:'USD'},'KRW').currency,'USD');
});
test('외부 주간 시장 추이(BE #140)는 선택 통화를 BE에 전달한다',()=>{
  assert.deepEqual(currencyQuery('marketHistory',{gpu_model:'B300',period_months:6},'KRW'),{gpu_model:'B300',period_months:6,currency:'KRW'});
  assert.deepEqual(currencyQuery('marketHistory',{gpu_model:'B300',currency:'USD'},'USD'),{gpu_model:'B300',currency:'USD'});
});
