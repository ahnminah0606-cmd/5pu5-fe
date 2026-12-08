import test from 'node:test';
import assert from 'node:assert/strict';
import { chartCaptureText } from '../src/utils/chartCapture.js';
const data={type:'history',title:'B300 시장 가격 추이',currency:'USD',interval:'weekly',timeZone:'UTC',months:1,series:[{label:'시장 · Reserved · 1년',rows:[{date:'2026-11-01',median_price:0,x:.1},{date:'2026-11-08',median_price:4.49,x:.5},{date:'2026-11-15',median_price:null,x:.9}]}]};
test('captures contract, actual observations, unit, cadence, zero and missing values',()=>{const s=chartCaptureText(data);for(const expected of ['Reserved · 1년','2026-11-01: $0.00','2026-11-08: $4.49','2026-11-15: 미제공','USD / GPU 1장 / 1시간','주간 관측 · UTC'])assert.ok(s.includes(expected),expected);});
test('partial horizontal selection excludes observations outside the selected dates',()=>{const s=chartCaptureText(data,{from:.4,to:.6});assert.ok(s.includes('2026-11-08'));assert.ok(!s.includes('2026-11-01'));assert.ok(!s.includes('2026-11-15'));});
test('long history sampling retains first, last and extremes without inventing dates',()=>{const rows=Array.from({length:31},(_,i)=>({date:`2026-11-${String(i+1).padStart(2,'0')}`,median_price:i===14?100:i===20?-1:i,x:i/30}));const s=chartCaptureText({...data,series:[{label:'On-Demand',rows}]});for(const day of ['01','15','21','31'])assert.ok(s.includes(`2026-11-${day}:`));assert.ok(s.includes('31개 중 8개'));});
test('distribution exports actual labels and counts in selected currency',()=>{const s=chartCaptureText({type:'distribution',title:'가격 분포',currency:'KRW',bins:[{label:'₩3,000–₩4,000',count:12},{label:'₩4,000–₩5,000',count:0}]});assert.ok(s.includes('₩3,000–₩4,000: 12개'));assert.ok(s.includes('₩4,000–₩5,000: 0개'));});
test('점선 구간만 선택해도 관측 누락을 전달하고 중간 가격을 만들지 않는다',()=>{
 const s=chartCaptureText({...data,series:[{label:'사업자 · Reserved · 1년',rows:[{date:'2026-11-25',median_price:6.4,x:.1},{date:'2026-11-29',median_price:6.95,x:.9}],gaps:[{from:'2026-11-26',to:'2026-11-28',x1:.1,x2:.9}]}]},{from:.3,to:.7});
 assert.match(s,/2026-11-26~2026-11-28: 관측 없음/);assert.match(s,/점선은 앞뒤 관측 연결/);
 assert.doesNotMatch(s,/2026-11-27:|\$6|선택 범위에 관측값 없음/);
});
test('selects observed series before limiting six, including a seventh-only observation',()=>{
 const series=Array.from({length:7},(_,i)=>({label:`선 ${i+1}`,rows:[{date:'2026-12-03',x:i===6?.8:.1,median_price:i+1}]}));
 const s=chartCaptureText({...data,series},{from:.7,to:.9});
 assert.ok(s.includes('선 7'));assert.ok(s.includes('2026-12-03: $7.00'));assert.ok(!s.includes('선택 범위에 관측값 없음'));assert.ok(!s.includes('7개 중 6개'));
});
test('limits only series with selected observations and uses the same boundary tolerance for empty state',()=>{
 const series=Array.from({length:8},(_,i)=>({label:`계열 ${i}`,rows:[{date:'2026-12-03',x:.5,median_price:i}]}));
 const s=chartCaptureText({...data,series},{from:.4,to:.6});
 assert.ok(s.includes('선택 범위 계열 8개 중 6개'));assert.ok(!s.includes('계열 6\n'));
 const boundary=chartCaptureText({...data,series:[{label:'경계',rows:[{date:'2026-12-03',x:.399999,median_price:2}]}]},{from:.4,to:.6});
 assert.ok(boundary.includes('2026-12-03: $2.00'));assert.ok(!boundary.includes('선택 범위에 관측값 없음'));
 const empty=chartCaptureText({...data,series},{from:.8,to:.9});assert.ok(empty.includes('선택 범위에 관측값 없음'));
});
