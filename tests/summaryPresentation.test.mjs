import test from 'node:test';
import assert from 'node:assert/strict';
import { rankProviderOffers, summaryProviderRankings, priceChange, nextProviderFrame, providerRotationMs } from '../src/utils/summaryPresentation.js';

test('회사가 여러 상품을 가져도 가장 낮은 단가 한 번만 표시하고 동률 순위를 유지', () => {
  const rows = rankProviderOffers([
    { providerId: 'a', name: 'A', price: 8 }, { providerId: 'a', name: 'A', price: 5 },
    { providerId: 'b', name: 'B', price: 5 }, { providerId: 'c', name: 'C', price: 6 },
    { providerId: 'd', name: 'D', price: 7 }, { providerId: 'none', name: '문의', price: null },
  ]);
  assert.deepEqual(rows.map(row => [row.providerId, row.price, row.rank, row.tied]), [['a',5,1,true],['b',5,1,true],['c',6,3,false]]);
});

test('요약과 같은 계약·약정의 VALID만 순위에 사용, 품절은 제외하지 않음', () => {
  const config = (id, price_status, price, billing_type='reserved', contract_months=18) => ({id,price_status,normalized_price_usd_per_gpu_hour:price,billing_type,contract_months,availability:'out_of_stock'});
  const providers = [{id:'a',name:'A',configurations:[config('low','starting',1),config('valid','VALID',5),config('other','VALID',2,'spot'),config('term','VALID',3,'reserved',36)]},
    {id:'b',name:'B',configurations:[config('old','confirmed',6)]}, {id:'c',name:'C',configurations:[config('unknown',undefined,1)]}];
  const rows = summaryProviderRankings(providers,{billing_type:'reserved',contract_months:18});
  assert.deepEqual(rows.map(row=>[row.providerId,row.offeringId,row.price]),[['a','valid',5],['b','old',6]]);
  assert.equal(summaryProviderRankings(providers,{billing_type:'reserved',contract_months:null})[0].price,3);
});

test('회사 0곳·1곳과 공개 가격 0원을 허용하며 없는 순위를 생성하지 않음', () => {
  assert.deepEqual(rankProviderOffers([]),[]);
  assert.deepEqual(rankProviderOffers([{providerId:'free',name:'Free',price:0}]).map(row=>[row.rank,row.price]),[[1,0]]);
  assert.equal(rankProviderOffers([{providerId:'x',name:'X',price:-1}]).length,0);
});

test('PRICE-003의 소문자 valid를 요약 순위에 포함하고 범위·시작가·미공개는 제외', () => {
  const configuration = (id, price_status, value) => ({ id, price_status, billing_type: 'on_demand',
    contract_months: null, normalized_price_usd_per_gpu_hour: value });
  const providers = [
    { id: 'seeweb', name: 'Seeweb', configurations: [configuration('valid-offer', 'valid', 5.51)] },
    { id: 'range', name: 'Range', configurations: [configuration('range-offer', 'range', 1)] },
    { id: 'starting', name: 'Starting', configurations: [configuration('starting-offer', 'starting', 2)] },
    { id: 'custom', name: 'Custom', configurations: [configuration('custom-offer', 'custom', 3)] },
    { id: 'hidden', name: 'Hidden', configurations: [configuration('hidden-offer', 'not_disclosed', null)] },
    { id: 'unknown', name: 'Unknown', configurations: [configuration('unknown-offer', undefined, 4)] },
  ];
  assert.deepEqual(summaryProviderRankings(providers, { billing_type: 'on_demand' })
    .map(row => [row.providerId, row.price]), [['seeweb', 5.51]]);
});

test('전일 값 결측은 0%와 구분하고 상승·하락·동일·이전 0원을 계산', () => {
  assert.equal(priceChange(5,null),null);assert.equal(priceChange(5,undefined),null);
  assert.equal(priceChange(null,5),null);assert.equal(priceChange(5,-1),null);
  assert.deepEqual(priceChange(6,5),{direction:'up',amount:1,percent:20});
  assert.deepEqual(priceChange(4,5),{direction:'down',amount:-1,percent:-20});
  assert.deepEqual(priceChange(5,5),{direction:'same',amount:0,percent:0});
  assert.deepEqual(priceChange(2,0),{direction:'up',amount:2,percent:null});
  assert.deepEqual(priceChange(0,0),{direction:'same',amount:0,percent:0});
});

test('4초 주기와 1→2→3→1 전환, 1곳에서는 불필요한 전환 없음', () => {
  assert.equal(providerRotationMs,4000);
  let frame={index:0,previous:null,sequence:0};
  assert.equal(nextProviderFrame(frame,1),frame);
  for(const [index,previous] of [[1,0],[2,1],[0,2]]){
    frame=nextProviderFrame(frame,3);assert.equal(frame.index,index);assert.equal(frame.previous,previous);
  }
});
