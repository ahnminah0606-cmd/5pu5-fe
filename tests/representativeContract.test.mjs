import test from 'node:test';
import assert from 'node:assert/strict';
import {representativeReservedTerm} from '../src/utils/representativeContract.js';
import {providerHistorySeries} from '../src/utils/providerHistory.js';
const row=(date,term,count,value=1)=>({date,billing_type:'RESERVATION',reservation_months:term,offering_count:count,median_price:value});
test('1년 우선 없이 최근 관측일의 상품 수를 비교하고 동률은 짧은 알려진 기간으로 고른다',()=>{
 assert.equal(representativeReservedTerm([row('2026-12-07',12,10),row('2026-12-07',36,20)]),36);
 assert.equal(representativeReservedTerm([row('2026-12-06',12,100),row('2026-12-07',36,2),row('2026-12-07',24,3)]),24);
 assert.equal(representativeReservedTerm([row('2026-12-07',36,5),row('2026-12-07',24,5),row('2026-12-07',null,5)]),24);
 assert.equal(representativeReservedTerm([row('2026-12-07',null,5)]),null);
 assert.equal(representativeReservedTerm([]),null);
});
test('대표 기간은 사업자별로 고르고 조회 중간에 다른 기간으로 바꾸거나 결측값을 만들지 않는다',()=>{
 const a={model:'B300',providerId:'a',providerName:'A'},b={...a,providerId:'b',providerName:'B'};
 const first=[row('2026-12-01',12,100,8),row('2026-12-07',12,1,8),row('2026-12-07',36,3,5)];
 const second=[row('2026-12-01',12,2,7),row('2026-12-07',12,3,7),row('2026-12-07',36,1,4)];
 const before=JSON.stringify([first,second]);
 const lines=providerHistorySeries([a,b],[{...a,status:'success',data:{rows:first}},{...b,status:'success',data:{rows:second}}],{});
 assert.equal(lines.length,2);assert.deepEqual(lines.map(line=>line.offer.contractMonths),[36,12]);
 assert.deepEqual(lines[0].rows.map(row=>row.date),['2026-12-07']);
 assert.deepEqual(lines[1].rows.map(row=>row.median_price),[7,7]);
 assert.equal(JSON.stringify([first,second]),before);
});
