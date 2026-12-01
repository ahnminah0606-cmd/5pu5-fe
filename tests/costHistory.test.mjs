import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreCostRecord, costBillForSave } from '../src/utils/costHistory.js';
import { createCostDraft, costExampleValues } from '../src/utils/costDraft.js';
import { costCalculateRequest } from '../src/utils/costRequest.js';
const input = {gpu_model:'B300',gpu_count:24,unit_price_krw:40000000,useful_life_months:48,availability_rate:.980001,paid_utilization_rate:.7,target_margin_rate:.3,billing_hours:744,fx_krw_per_usd:1440,monthly_opex:{facility_krw:20000000,network_krw:0,operations_krw:null,usage_krw:280000,labor_krw:300}};
const result = {monthly_opex_krw:20280300,monthly_depreciation_krw:20000000,monthly_total_cost_krw:40280300,paid_gpu_hours:12249.216,cost_per_gpu_hour_krw:3288.4,recommended_price_krw:4697.7,recommended_price_usd:3.26,applied_target_margin_rate:.3,market:null,strategies:[{strategy:'balanced',price_krw:4697.7,price_usd:3.26}]};
const record = {input,result,label:'저장 기록',selected_strategy:'custom',selected_price_krw:6000,created_at:'2026-11-30T01:00:00Z',bill:null};
test('처음에는 모든 숫자 칸이 비어 있고 예시 숫자는 계산 요청을 채우지 않는다',()=>{
 const draft=createCostDraft();for(const key of Object.keys(costExampleValues))assert.equal(draft[key],'');
 const parsed=costCalculateRequest({...draft,model:'B300'});assert.equal(parsed.valid,false);
 for(const key of ['gpuCount','purchasePrice','lifetimeMonths','availability','utilization','margin','billingHours','exchangeRate'])assert.ok(parsed.errors[key]);
});
test('저장 입력을 복원하면 비율·0원·미기재와 직접 판매가를 보존하고 같은 API 입력으로 돌아간다',()=>{
 const saved=restoreCostRecord(record,['B300']);assert.equal(saved.draft.availability,'98.0001');assert.equal(saved.draft.network,'0');assert.equal(saved.draft.operations,'');assert.equal(saved.draft.labor,'300');
 assert.equal(saved.strategy,'custom');assert.equal(saved.customPrice,'6000');assert.equal(saved.result.cost_per_gpu_hour_krw,3288.4);
 const expected=structuredClone(input);delete expected.monthly_opex.operations_krw;assert.deepEqual(saved.input,expected);assert.equal(record.input.monthly_opex.operations_krw,null);
});
test('잘못된 입력·지원하지 않는 모델·누락된 결과는 기존 화면을 덮어쓸 복원값을 만들지 않는다',()=>{
 for(const bad of [{...record,input:{...input,gpu_model:'unknown'}},{...record,input:{...input,billing_hours:0}},{...record,result:null}])assert.throws(()=>restoreCostRecord(bad,['B300']));
});
test('기록 상세의 파일 지문 누락을 추측하지 않고 재저장 시 허용된 원본 필드만 사용한다',()=>{
 assert.equal(costBillForSave({bill_id:1,file_name:'청구서.xlsx'}),null);
 const original={bill_id:1,file_name:'청구서.xlsx',file_sha256:'a'.repeat(64),parser_version:'v1',network_krw:0,billing_hours:744,billing_hours_source:'invoice_hours',created_at:'saved'};
 const saved=costBillForSave(original);assert.equal(saved.network_krw,0);assert.equal(saved.file_sha256,original.file_sha256);assert.equal('bill_id' in saved,false);assert.equal('created_at' in saved,false);assert.equal(original.bill_id,1);
});
