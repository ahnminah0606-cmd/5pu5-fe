import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import {createMarketReport} from '../src/services/exportMarketReport.js';

const cadence={label:'일별',dateLabel:'한국 날짜 기준',timeZone:'Asia/Seoul',interval:'daily'};
function group(){return {type:'on_demand',months:null,summary:{min:0,median:5,max:10,sample_count:99,provider_count:7},providers:[{id:'p',configurations:[
  {id:'zero',billing_type:'on_demand',normalized_price_usd_per_gpu_hour:0,price_status:'valid'},
  {id:'quote',billing_type:'on_demand',normalized_price_usd_per_gpu_hour:null,price_status:'valid'},
  {id:'starting',billing_type:'on_demand',normalized_price_usd_per_gpu_hour:2,price_status:'starting'},
]}],history:{rows:[
  {date:'2026-11-27',billing_type:'ON_DEMAND',min_price:0,median_price:0,max_price:0,offering_count:1,provider_count:1},
  {date:'2026-11-30',billing_type:'ON_DEMAND',min_price:0,median_price:5,max_price:10,offering_count:2,provider_count:1},
]}};}
async function open(options={}){
 const bytes=await createMarketReport({model:'B300',mode:'api',groups:[group()],cadence,...options});
 const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(bytes);
 return {workbook,zip:await JSZip.loadAsync(bytes)};
}
test('데이터 엑셀은 첫 행부터 표이며 병합·차트 없이 숫자와 날짜를 보존',async()=>{
 const {workbook:b,zip}=await open();
 assert.deepEqual(b.worksheets.map(s=>s.name),['상품 구성','요약','추이','가격대 분포','조회 조건']);
 const s=b.getWorksheet('요약');
 assert.equal(s.getCell('A1').value,'GPU 모델');assert.equal(s.getCell('A2').value,'B300');
 assert.equal(s.getCell('E2').value,0);assert.equal(s.getCell('F2').value,null);assert.equal(s.getCell('G2').value,5);assert.equal(s.getCell('J2').value,99);assert.equal(s.getCell('K2').value,7);
 assert.equal(s.views[0].ySplit,1);assert.ok(s.autoFilter);
 assert.equal(b.getWorksheet('추이').getCell('G2').value,0);
 assert.equal(b.getWorksheet('추이').getCell('B2').value.toISOString(),'2026-11-27T00:00:00.000Z');
 assert.equal(b.getWorksheet('추이').rowCount,3); // No synthetic gap rows.
 assert.equal(b.getWorksheet('가격대 분포').getCell('H2').value,1);
 assert.equal(Object.keys(zip.files).some(path=>/charts\/|drawings\//.test(path)),false);
 for(let i=1;i<=5;i++)assert.doesNotMatch(await zip.file(`xl/worksheets/sheet${i}.xml`).async('string'),/<mergeCells/);
});

test('현재 목록의 상품을 사업자명과 한 행씩 내보내고 계약·수량·0원·미제공 값을 유지',async()=>{
 const configurations=Array.from({length:192},(_,i)=>({id:`item-${i}`,name:`구성 ${i}`,gpu_count:i%2?2:1,
   billing_type:i%2?'reserved':'on_demand',contract_months:i%2?36:null,
   normalized_price_usd_per_gpu_hour:i===0?0:i===1?null:6.5,node_price_usd_per_hour:i===0?0:i===1?null:13,
   memory_gb_per_gpu:288,vcpu:null,ram_gb:128,availability:'unknown'}));
 const providers=[{name:'A사업자',configurations:configurations.slice(0,100)},{name:'B사업자',configurations:configurations.slice(100)}];
 const {workbook:b}=await open({groups:[group(),group()],currentProviders:providers});
 const s=b.getWorksheet('상품 구성');assert.equal(s.rowCount,193);assert.equal(s.getCell('A1').value,'사업자명');
 assert.equal(s.getCell('A2').value,'A사업자');assert.equal(s.getCell('A102').value,'B사업자');
 assert.equal(s.getCell('J2').value,0);assert.equal(s.getCell('J3').value,null);
 assert.equal(s.getCell('D3').value,2);assert.equal(s.getCell('I3').value,36);assert.equal(s.getCell('F3').value,null);
 const values=new Map();b.getWorksheet('조회 조건').eachRow(row=>values.set(row.getCell(1).value,row.getCell(2).value));
 assert.equal(values.get('현재 조회 사업자 (곳)'),2);assert.equal(values.get('내보낸 상품 구성 (개)'),192);
});
test('수집 원화 미제공은 가격 빈칸·설명으로 남기고 고정 환율 대체를 거부',async()=>{
 const {workbook:b}=await open({mode:'demo',currency:'KRW',factor:null});
 const s=b.getWorksheet('요약');assert.equal(s.getCell('G2').value,null);assert.equal(s.getCell('L2').value,'원화 미제공');
 assert.equal(b.getWorksheet('추이').rowCount,1);assert.equal(b.getWorksheet('가격대 분포').rowCount,1);
 assert.match(b.getWorksheet('조회 조건').getCell('B2').value,/예시 데이터/);
 await assert.rejects(open({mode:'api',currency:'KRW',factor:1440}));
 await assert.rejects(open({mode:'demo',currency:'KRW',factor:1440}));
});

test('요약의 표본·사업자 수는 같은 API 응답을 쓰며 미제공·0개를 목록 건수로 메우지 않는다',async()=>{
 const g=group();g.summary={min:null,p25:null,median:null,p75:null,max:null,sample_count:0,provider_count:0};
 const {workbook:b}=await open({groups:[g]});const s=b.getWorksheet('요약');
 assert.equal(s.getCell('F1').value,'25% 가격');assert.equal(s.getCell('H1').value,'75% 가격');
 assert.equal(s.getCell('J1').value,'표본 상품');assert.equal(s.getCell('K1').value,'사업자');
 assert.equal(s.getCell('J2').value,0);assert.equal(s.getCell('K2').value,0);
 assert.equal(s.getCell('L2').value,'현재 표본 없음 (표본 0개)');
 delete g.summary.sample_count;delete g.summary.provider_count;
 const missing=(await open({groups:[g]})).workbook.getWorksheet('요약');
 assert.equal(missing.getCell('J2').value,null);assert.equal(missing.getCell('K2').value,null);
 assert.equal(missing.getCell('L2').value,'가격 미제공');
});
test('빈 이력은 제목 행만 두고 조회 조건의 숫자 필터를 보존',async()=>{
 const g=group();g.history.rows=[];
 const {workbook:b}=await open({groups:[g],query:{price_min:0,gpu_count_max:8,contract_months:36}});
 assert.equal(b.getWorksheet('추이').rowCount,1);
 const values=new Map();b.getWorksheet('조회 조건').eachRow(row=>values.set(row.getCell(1).value,row.getCell(2).value));
 assert.equal(values.get('가격 최솟값 (USD)'),0);assert.equal(values.get('GPU 수량 최댓값'),8);assert.equal(values.get('약정 (개월)'),36);
});

test('추이 사업자명은 현재 목록 대신 날짜별 집계 응답을 쓰고 누락은 구분',async()=>{
 const g=group();
 g.history.rows[0].providers=[{id:'old',name:'과거 사업자'}];
 g.history.rows[1].provider_count=2;
 g.history.rows[1].providers=[{id:'a',name:'A Cloud'},{id:'b',name:'B Cloud'}];
 const {workbook:b}=await open({groups:[g],currentProviders:[{name:'현재 사업자',configurations:[]}]});
 const s=b.getWorksheet('추이');
 assert.equal(s.getCell('K1').value,'사업자명');
 assert.equal(s.getCell('K2').value,'과거 사업자');
 assert.equal(s.getCell('K3').value,'A Cloud\nB Cloud');
 assert.equal(s.getCell('K3').alignment.wrapText,true);
 assert.ok(s.getRow(3).height>s.getRow(2).height);
 delete g.history.rows[0].providers;
 g.history.rows[1].providers.pop();
 const missing=(await open({groups:[g]})).workbook.getWorksheet('추이');
 assert.equal(missing.getCell('K2').value,'사업자명 미제공');
 assert.equal(missing.getCell('K3').value,'사업자명 미제공');
});


test('상품명 누락 시 모델명을 쓰고 미제공 CPU·RAM은 빈칸으로 유지한다',async()=>{
 const {workbook}=await open({currentProviders:[{name:'판매처',configurations:[{name:'  ',vcpu:null,ram_gb:null,billing_type:'on_demand'},{name:'실제 상품',vcpu:32,ram_gb:128,billing_type:'on_demand'}]}]});
 const sheet=workbook.getWorksheet('상품 구성');
 assert.equal(sheet.getCell('C2').value,'B300');assert.equal(sheet.getCell('F2').value,null);assert.equal(sheet.getCell('G2').value,null);
 assert.equal(sheet.getCell('C3').value,'실제 상품');assert.equal(sheet.getCell('F3').value,32);assert.equal(sheet.getCell('G3').value,128);
});

test('엑셀의 사업자 국가 조건을 사람이 읽을 수 있는 이름으로 표시한다', async () => {
 for (const [region, expected] of [['KR','국내 (한국)'], ['overseas','국외 (한국 제외)'], ['all','전체 국가']]) {
  const {workbook} = await open({query:{region}});
  const values = new Map(); workbook.getWorksheet('조회 조건').eachRow(row => values.set(row.getCell(1).value,row.getCell(2).value));
  assert.equal(values.get('사업자 국가'), expected);
 }
});
