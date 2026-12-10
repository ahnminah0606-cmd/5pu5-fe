import test from 'node:test';
import assert from 'node:assert/strict';
import {joinedMarketHistory} from '../src/utils/historySeries.js';
import {historyPath} from '../src/utils/historyCadence.js';
test('11/24 전후 실제 관측은 계약 유형별 한 경로로 연결하고 날짜나 가격을 만들지 않는다',()=>{
 const prior={id:'external:ON_DEMAND',key:'ON_DEMAND',rows:[{date:'2026-11-17',median_price:7},{date:'2026-11-25',median_price:99}]};
 const recent={id:'ON_DEMAND',key:'ON_DEMAND',rows:[{date:'2026-11-24',median_price:8},{date:'2026-11-25',median_price:9}]};
 const [line]=joinedMarketHistory([recent],[prior],'2026-11-24');
 assert.deepEqual(line.rows.map(row=>[row.date,row.median_price]),[['2026-11-17',7],['2026-11-24',8],['2026-11-25',9]]);
 assert.equal(line.rows[0].external,true);
 assert.equal((historyPath(line.rows,r=>r,r=>r,line.interval).match(/M/g)||[]).length,1);
});
test('Reserved의 서로 다른 약정은 섞지 않고 과거 자료가 없으면 현재 관측을 유지한다',()=>{
 const recent={id:'RESERVATION:12',key:'RESERVATION',rows:[{date:'2026-11-20',median_price:8}]};
 const prior={id:'external:RESERVATION:36',key:'RESERVATION',rows:[{date:'2026-11-17',median_price:6}]};
 const lines=joinedMarketHistory([recent],[prior],'2026-11-24');
 assert.equal(lines.length,2);assert.equal(lines[0].rows[0].median_price,8);assert.equal(lines[1].rows[0].median_price,6);
});
