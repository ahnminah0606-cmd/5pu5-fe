import {test} from 'node:test';import assert from 'node:assert/strict';
import {providerHistoryQuery,loadProviderHistories,providerHistorySeries} from '../src/utils/providerHistory.js';
const target={model:'H100',providerId:'runcrate',providerName:'Runcrate'};
test('provider history omits offering IDs and preserves selected filters',()=>{
 const q=providerHistoryQuery(target,{offering_id:'current-only',provider:'other',gpu_model:'B300',currency:'KRW',period_months:1,billing_type:'on_demand',price_min:0,price_max:9000,contract_months:null,include_unknown_stock:true});
 assert.deepEqual(q,{provider:'runcrate',gpu_model:'H100',currency:'KRW',period_months:1,billing_type:'on_demand',price_min:0,price_max:9000,contract_months:null});
});
test('one current product does not remove the fourteen historical daily observations',async()=>{
 const rows=Array.from({length:14},(_,i)=>({date:new Date(Date.UTC(2026,10,24+i)).toISOString().slice(0,10),median_price:2+i/100,billing_type:'ON_DEMAND',offering_count:1}));
 const calls=[];const results=await loadProviderHistories([target,{...target,id:'second-product'}],{period_months:1,billing_type:'on_demand'},async q=>{calls.push(q);return{rows};});
 const series=providerHistorySeries([target],results,{});assert.equal(calls.length,1);assert.equal(calls[0].provider,'runcrate');assert.ok(!('offering_id'in calls[0]));assert.equal(series[0].rows.length,14);assert.equal(series[0].rows[0].date,'2026-11-24');assert.equal(series[0].rows.at(-1).date,'2026-12-07');
});
test('All keeps contract types and Reserved periods separate without averaging medians',()=>{
 const rows=[['ON_DEMAND',null,3],['SPOT',null,2],['RESERVATION',12,1.5],['RESERVATION',36,1]].map(([billing_type,reservation_months,median_price])=>({date:'2026-12-07',billing_type,reservation_months,median_price}));
 const series=providerHistorySeries([target],[{...target,status:'success',data:{rows}}],{});assert.equal(series.length,4);assert.deepEqual(series.map(s=>s.rows[0].median_price),[3,2,1.5,1]);
});
test('a failed provider is omitted without suppressing another successful provider',()=>{const other={...target,providerId:'other'};assert.equal(providerHistorySeries([target,other],[{...target,status:'error'},{...other,status:'success',data:{rows:[{date:'2026-12-07',billing_type:'ON_DEMAND',median_price:0}]}}],{}).length,1);});
