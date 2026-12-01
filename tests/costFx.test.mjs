import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchUsdKrw, validateUsdKrw } from '../src/services/fxApi.js';
import { applyInitialFx, costFxSourceLabel, costDraftWithFxFallback } from '../src/utils/costFx.js';
import { createCostDraft } from '../src/utils/costDraft.js';
import { costCalculateRequest, costSaveRequest } from '../src/utils/costRequest.js';
const bank={fx_krw_per_usd:1452.3,base_date:'2026-11-30',source:'koreaexim',source_label:'한국수출입은행 매매기준율',fetched_at:'2026-11-30T02:10:04Z',stale:false,warnings:[]};
test('환율 GET은 쿼리·토큰 없이 공개 API를 한 번 호출한다',async()=>{
 let calls=0;const data=await fetchUsdKrw({baseUrl:'/api/v1/',fetchImpl:async(url,options)=>{calls++;assert.equal(url,'/api/v1/fx/usd-krw');assert.equal(options.method,undefined);assert.deepEqual(options.headers,{Accept:'application/json'});assert.equal(options.credentials,'omit');return new Response(JSON.stringify({success:true,data:bank}));}});
 assert.equal(calls,1);assert.deepEqual(data,bank);
});
test('늦은 환율 응답은 직접 입력·삭제·기록 복원 값을 덮어쓰지 않는다',()=>{
 const blank=createCostDraft();assert.equal(applyInitialFx(blank,false,bank).exchangeRate,'1452.3');assert.equal(blank.exchangeRate,'');
 assert.equal(applyInitialFx(blank,true,bank),blank);
 for(const exchangeRate of ['1400','0','1440']){const draft={...blank,exchangeRate};assert.equal(applyInitialFx(draft,false,bank),draft);assert.equal(applyInitialFx(draft,true,bank),draft);}
});
test('기본값·오래된 고시 경고는 서버 메시지를 그대로 보존하고 잘못된 응답은 쓰지 않는다',()=>{
 const fallback={...bank,fx_krw_per_usd:1440,base_date:null,source:'default',source_label:'기본값',stale:true,warnings:[{code:'FX_DEFAULT_USED',message:'은행 고시 환율을 받지 못해 기본값 1,440원을 넣었어요. 실제 환율로 고쳐 주세요.'}]};
 assert.equal(validateUsdKrw(fallback),fallback);assert.equal(fallback.warnings[0].message,'은행 고시 환율을 받지 못해 기본값 1,440원을 넣었어요. 실제 환율로 고쳐 주세요.');
 for(const patch of [{fx_krw_per_usd:null},{fx_krw_per_usd:0},{fx_krw_per_usd:Infinity},{fx_krw_per_usd:1452.12345},{warnings:[{}]},{source:'unknown'}])assert.throws(()=>validateUsdKrw({...bank,...patch}));
});
test('404·연결 실패·잘못된 JSON은 초기 환율을 만들지 않는다',async()=>{
 for(const fetchImpl of [async()=>new Response('{}',{status:404}),async()=>{throw new Error('offline');},async()=>new Response('html')])await assert.rejects(fetchUsdKrw({fetchImpl}));
 assert.equal(createCostDraft().exchangeRate,'');
});
test('환율 출처·기준일·경고를 계산·저장 요청에 섞지 않는다',()=>{
 const draft={...createCostDraft(),model:'B300',facility:'0',billingHours:'744',gpuCount:'24',purchasePrice:'40000000',lifetimeMonths:'48',availability:'98',utilization:'70',margin:'30',exchangeRate:'1452.3',...bank};
 const parsed=costCalculateRequest(draft);assert.equal(parsed.valid,true);const saved=costSaveRequest(parsed.input);
 assert.equal(saved.fx_krw_per_usd,1452.3);for(const key of ['source','source_label','base_date','fetched_at','stale','warnings','fx_source','fx_base_date'])assert.equal(key in saved,false);
});
test('저장 기록의 환율 출처는 서버 필드로만 표시하고 과거 null 출처는 추측하지 않는다',()=>{
 assert.equal(costFxSourceLabel('koreaexim','2026-11-30'),'은행 고시 2026-11-30');assert.equal(costFxSourceLabel('default',null),'기본값');assert.equal(costFxSourceLabel('manual',null),'직접 입력');assert.equal(costFxSourceLabel(null,null),'');
});

test('은행 조회 실패·이상값·오래된 고시는 BE가 반환한 환율과 경고를 그대로 사용한다',()=>{
 for(const code of ['FX_FETCH_FAILED','FX_OUTLIER_REJECTED','FX_BASE_DATE_OLD']) {
  const data={...bank,fx_krw_per_usd:1478.5,stale:true,warnings:[{code,message:'서버가 보낸 경고 문장'}]};
  assert.equal(validateUsdKrw(data),data);
  assert.equal(applyInitialFx(createCostDraft(),false,data).exchangeRate,'1478.5');
  assert.equal(data.warnings[0].message,'서버가 보낸 경고 문장');
 }
 assert.equal(applyInitialFx(createCostDraft(),false,{...bank,base_date:'2026-11-27'}).exchangeRate,'1452.3');
});
test('BE 호출 실패 때만 빈 예시를 계산값1440으로 쓰고 실제 화면 초안은 채우지 않는다',()=>{
 const draft=createCostDraft();const effective=costDraftWithFxFallback(draft,'error',false);
 assert.equal(draft.exchangeRate,'');assert.equal(effective.exchangeRate,'1440');
 for(const status of ['idle','loading','success'])assert.equal(costDraftWithFxFallback(draft,status,false),draft);
 assert.equal(costDraftWithFxFallback(draft,'error',true),draft);
 const manual={...draft,exchangeRate:'1500'};assert.equal(costDraftWithFxFallback(manual,'error',false),manual);
 const complete={...draft,...{model:'B300',facility:'0',billingHours:'744',gpuCount:'24',purchasePrice:'40000000',lifetimeMonths:'48',availability:'98',utilization:'70',margin:'30'}};
 const parsed=costCalculateRequest(costDraftWithFxFallback(complete,'error',false));assert.equal(parsed.valid,true);assert.equal(parsed.input.fx_krw_per_usd,1440);
});

test('성공한 서버 기본값도 회색 예시로 남기고 경고와 계산용1440만 사용한다',()=>{
 const data={...bank,source:'default',source_label:'기본값',fx_krw_per_usd:1440,base_date:null,stale:true,warnings:[{code:'FX_DEFAULT_USED',message:'서버 기본값 안내'}]};
 const blank=createCostDraft();assert.equal(applyInitialFx(blank,false,data),blank);
 assert.equal(costDraftWithFxFallback(blank,'success',false,data).exchangeRate,'1440');
 assert.equal(blank.exchangeRate,'');assert.equal(validateUsdKrw(data).warnings[0].message,'서버 기본값 안내');
 assert.equal(costDraftWithFxFallback(blank,'success',true,data),blank);
 const manual={...blank,exchangeRate:'1500'};assert.equal(applyInitialFx(manual,false,data),manual);assert.equal(costDraftWithFxFallback(manual,'success',false,data),manual);
 assert.equal(costDraftWithFxFallback(blank,'success',false,bank),blank);
});
