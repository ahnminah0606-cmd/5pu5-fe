import test from 'node:test';
import assert from 'node:assert/strict';
import { createCostRecordEditor } from '../src/utils/costRecordEditor.js';
import { costSaveRequest } from '../src/utils/costRequest.js';
const original = { calculation_id:7, label:'자동 이름', selected_strategy:'balanced', selected_price_krw:3000,
  selected_price_usd:2, input:{gpu_count:24}, result:{cost_per_gpu_hour_krw:2000} };
const tick = () => new Promise(resolve => setImmediate(resolve));
function setup() {
  const calls=[], saved=[], states=[];
  const editor=createCostRecordEditor({patch:(id,body,signal)=>new Promise((resolve,reject)=>calls.push({id,body,signal,resolve,reject})),onSaved:r=>saved.push(r),onChange:s=>states.push(s)});
  editor.reset(structuredClone(original));
  return {editor,calls,saved,states};
}
test('계산 저장 요청에는 서버 자동 이름을 위한 label을 보내지 않고 원본 bill을 보존한다',()=>{
 const bill={file_sha256:'a'.repeat(64),network_krw:0};
 const body=costSaveRequest({gpu_count:24},{bill,strategy:'premium'});
 assert.equal(Object.hasOwn(body,'label'),false);assert.equal(body.bill,bill);assert.equal(body.selected_strategy,'premium');
 assert.equal(Object.hasOwn(body,'selected_price_krw'),false);
});
test('전략 연속 변경을 직렬화하며 대기 중 마지막 선택과 이름을 다음 PATCH 하나로 보낸다',async()=>{
 const {editor,calls,saved}=setup();
 editor.edit('strategy','premium');editor.commit('strategy');
 editor.edit('strategy','aggressive');editor.commit('strategy');
 editor.edit('strategy','balanced');editor.commit('strategy');
 editor.edit('label',' 새 이름 ');editor.commit('label');
 assert.equal(calls.length,1);assert.deepEqual(calls[0].body,{selected_strategy:'premium'});
 calls[0].resolve({...original,selected_strategy:'premium',selected_price_krw:4000});await tick();
 assert.equal(calls.length,2);assert.equal(calls[1].id,7);
 assert.deepEqual(calls[1].body,{label:'새 이름',selected_strategy:'balanced'});
 assert.equal(editor.snapshot().values.strategy,'balanced');
 calls[1].resolve({...original,label:'새 이름'});await tick();
 assert.equal(editor.snapshot().savedRecord.label,'새 이름');assert.equal(editor.snapshot().values.label,'새 이름');assert.equal(saved.length,2);
 editor.commit('label');editor.commit('strategy');assert.equal(calls.length,2);
});
test('직접 가격은 양수·소수 둘째 자리만 커밋하고 가격 변경마다 custom 전략을 같이 보낸다',async()=>{
 const {editor,calls}=setup();editor.edit('strategy','custom');
 for(const value of ['', '0', '-1','1.001']){editor.edit('customPrice',value);editor.commit('strategy');assert.equal(calls.length,0);assert.ok(editor.snapshot().errors.customPrice);}
 editor.edit('customPrice','15000.25');editor.commit('strategy');
 assert.deepEqual(calls[0].body,{selected_strategy:'custom',selected_price_krw:15000.25});
 calls[0].resolve({...original,selected_strategy:'custom',selected_price_krw:15000.25});await tick();
 editor.edit('customPrice','16000');editor.commit('strategy');
 assert.deepEqual(calls[1].body,{selected_strategy:'custom',selected_price_krw:16000});
});
test('이름은 입력만 할 때 보내지 않으며 빈 이름 복원 응답을 반영한다',async()=>{
 const {editor,calls}=setup();editor.edit('label','');assert.equal(calls.length,0);
 editor.commit('label');assert.deepEqual(calls[0].body,{label:''});
 calls[0].resolve({...original,label:'서버 자동 이름'});await tick();
 assert.equal(editor.snapshot().values.label,'서버 자동 이름');
});
test('앞 요청 성공이 아직 커밋하지 않은 입력이나 대기 이후 새로 편집한 이름을 덮지 않는다',async()=>{
 const {editor,calls}=setup();editor.edit('strategy','premium');editor.commit('strategy');
 editor.edit('label','커밋한 이름');editor.commit('label');editor.edit('label','아직 입력 중');
 calls[0].resolve({...original,selected_strategy:'premium'});await tick();
 assert.equal(editor.snapshot().values.label,'아직 입력 중');
 calls[1].resolve({...original,selected_strategy:'premium',label:'커밋한 이름'});await tick();
 assert.equal(editor.snapshot().values.label,'아직 입력 중');assert.equal(editor.snapshot().savedRecord.label,'커밋한 이름');
});
test('전략 PATCH 응답이 도착해도 다시 선택한 직접 입력의 가격 초안을 지우지 않는다',async()=>{
 const {editor,calls}=setup();editor.reset({...original,selected_strategy:'custom',selected_price_krw:15000});
 editor.edit('strategy','premium');editor.commit('strategy');editor.edit('strategy','custom');
 calls[0].resolve({...original,selected_strategy:'premium',selected_price_krw:4000});await tick();
 assert.equal(editor.snapshot().values.strategy,'custom');assert.equal(editor.snapshot().values.customPrice,'15000');
});
test('PATCH 실패 시 마지막 서버 기록으로 복원하고 400 필드 오류·404 안내를 유지한다',async()=>{
 for(const status of [400,404,405,0]){
  const {editor,calls}=setup();editor.edit('label','실패 이름');editor.commit('label');
  editor.edit('strategy','premium');editor.commit('strategy');
  calls[0].reject(Object.assign(new Error('반영 실패'),{status,details:[{field:'label',reason:'이름 확인'},{field:'request',reason:'요청 확인'}]}));await tick();
  assert.equal(calls.length,1);assert.equal(editor.snapshot().values.label,original.label);assert.equal(editor.snapshot().values.strategy,'balanced');
  assert.deepEqual(editor.snapshot().savedRecord.result,original.result);
  assert.equal(editor.snapshot().errors.label,status===400?'이름 확인':undefined);assert.match(editor.snapshot().message,/반영 실패/);
  assert.equal(editor.snapshot().savedRecord.calculation_id,7);
 }
});
test('새 기록·불러온 기록으로 바뀐 뒤 늦게 도착한 응답은 새 결과를 덮지 않는다',async()=>{
 const {editor,calls}=setup();editor.edit('label','옛 기록 수정');editor.commit('label');
 const next={...original,calculation_id:8,label:'불러온 기록'};editor.reset(next);
 calls[0].resolve({...original,label:'옛 기록 수정'});await tick();
 assert.equal(calls[0].signal.aborted,true);assert.equal(editor.snapshot().savedRecord.calculation_id,8);
 editor.edit('strategy','premium');editor.commit('strategy');assert.equal(calls[1].id,8);
 editor.reset();calls[1].reject(new Error('늦은 오류'));await tick();assert.equal(editor.snapshot().savedRecord,null);assert.equal(editor.snapshot().message,'');
});
