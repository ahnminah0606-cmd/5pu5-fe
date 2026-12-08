import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshotChange,snapshotFx} from '../src/utils/marketSnapshot.js';
test('변동값이 없는 예시는 동일 가격으로 표시하지 않고 실제 이전 0원과 구분한다',()=>{
 assert.equal(snapshotChange({median:9.07}).text,'변동 미제공');
 assert.equal(snapshotChange({median:null,previous:{median_price:1}}).text,'변동 미제공');
 assert.equal(snapshotChange({median:0,previous:{median_price:0}}).text,'변동 없음');
 assert.equal(snapshotChange({median:2,previous:{median_price:0}}).text,'변동률 미제공');
 assert.equal(snapshotChange({median:6,previous:{median_price:5}}).text,'+20.0%');
 assert.equal(snapshotChange({median:4,previous:{median_price:5}}).text,'−20.0%');
});
test('시세 환율은 은행 응답만 표시하고 원가의 기본값·누락·잘못된 값은 사용하지 않는다',()=>{
 assert.equal(snapshotFx({source:'default',fx_krw_per_usd:1440}),null);
 assert.equal(snapshotFx(null),null);
 assert.equal(snapshotFx({source:'koreaexim',fx_krw_per_usd:0}),null);
 assert.deepEqual(snapshotFx({source:'koreaexim',fx_krw_per_usd:1326.1,base_date:'2026-12-03',source_label:'은행',stale:true}),
   {text:'1,326.1',date:'2026-12-03',source:'은행',stale:true});
});
