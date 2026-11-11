// # 2026-11-10 | 과금 없는 가짜 SSE로 한글 분할·계약·실패·취소 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgentStream, sourcesFromEvidence } from '../src/services/agentStream.js';
import { readApiResponse } from '../src/services/apiResponse.js';

const rid = '00000000-0000-4000-8000-000000000001';
const evidence = { schema_version: 1, status: 'needs_details', rows: [], missing_fields: ['model'] };
const result = { format: 'markdown', answer: '한글 답변', data: evidence };
const events = [ ['status', { stage: 'accepted' }], ['delta', { text: '한글 ' }], ['delta', { text: '답변' }], ['result', result], ['done', { outcome: 'completed' }] ];
function frame(event, fields, sequence) {
  return `event: ${event}\r\ndata: ${JSON.stringify({ schema_version: 1, request_id: rid, sequence, ...fields })}\r\nid: ${rid}:${sequence}\r\n\r\n`;
}
const wire = list => ': ping\r\n\r\n' + list.map(([name, payload], i) => frame(name, payload, i + 1)).join('');
function response(text, bytesPerChunk = 100000) {
  const bytes = new TextEncoder().encode(text);
  let position = 0;
  return new Response(new ReadableStream({ pull(controller) {
    if (position === bytes.length) return controller.close();
    controller.enqueue(bytes.slice(position, position + bytesPerChunk)); position = Math.min(bytes.length, position + bytesPerChunk);
  } }), { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } });
}
const run = (list, onEvent, size) => createAgentStream({fetchImpl: async () => response(wire(list), size)})({endpoint:'/chat', message:'질문', onEvent});

test('POST는 message만 전송하고 한글 바이트 분할·CRLF·ping을 복원', async () => {
  let init; const received = [];
  const stream = createAgentStream({ fetchImpl: async (_url, options) => { init = options; return response(wire(events), 1); } });
  const answer = await stream({ endpoint:'/chat', message:' 질문 ', context:{model:'H100'}, messages:[], onEvent:(type,payload)=>received.push([type,payload]) });
  assert.deepEqual(JSON.parse(init.body), {message:'질문'});
  assert.equal(init.headers.Accept,'text/event-stream');
  assert.equal(init.method,'POST');
  assert.equal(answer.answer,'한글 답변');
  assert.equal(received.filter(([type])=>type==='result').length,1);
  assert.equal(received.filter(([type])=>type==='delta').map(([,p])=>p.text).join(''),'한글 답변');
  assert.equal(answer.evidence.status,'needs_details');
});
test('복수 이벤트가 한 청크에 와도 완료까지 해석', async () => assert.equal((await run(events)).answer,'한글 답변'));
test('done 없는 EOF·최종 result 없는 completed는 실패', async () => {
  await assert.rejects(run(events.slice(0,-1)), /완료 전에/);
  await assert.rejects(run([['done',{outcome:'completed'}]]), /형식/);
});
test('지원하지 않는 버전·순서·요청 ID·SSE ID는 거부', async () => {
  for (const change of [text=>text.replace('"schema_version":1','"schema_version":2'), text=>text.replace('"sequence":1','"sequence":2'), text=>text.replace(`id: ${rid}:1`,'id: wrong'), text=>text.replace(`"request_id":"${rid}","sequence":2`,'"request_id":"other","sequence":2')]) {
    const stream=createAgentStream({fetchImpl:async()=>response(change(wire(events)))});
    await assert.rejects(stream({endpoint:'/chat',message:'질문'}));
  }
});
test('SSE 오류는 HTTP 200이어도 실패하고 자동 재시도하지 않음', async () => {
  let calls=0;
  const stream=createAgentStream({fetchImpl:async()=>{calls++;return response(wire([['delta',{text:'일부'}],['error',{code:'MODEL_UNAVAILABLE',message:'모델 연결 실패'}],['done',{outcome:'failed'}]]));}});
  await assert.rejects(stream({endpoint:'/chat',message:'질문'}), {message:'모델 연결 실패',code:'MODEL_UNAVAILABLE'});
  assert.equal(calls,1);
});
test('HTTP 오류와 잘못된 콘텐츠 유형은 스트림 전에 거부', async () => {
  for (const status of [422,503,409]) {
    const stream=createAgentStream({fetchImpl:async()=>new Response(JSON.stringify({detail:{code:'SERVICE_NOT_READY'}}),{status})});
    await assert.rejects(stream({endpoint:'/chat',message:'질문'}), error=>error.status===status);
  }
  const stream=createAgentStream({fetchImpl:async()=>new Response('{}',{headers:{'Content-Type':'application/json'}})});
  await assert.rejects(stream({endpoint:'/chat',message:'질문'}), /SSE/);
});
const waitingFetch=async (_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true}));
test('취소 후 같은 클라이언트로 새 요청 가능', async () => {
  let wait=true;
  const stream=createAgentStream({fetchImpl:(url,options)=>wait ? waitingFetch(url,options) : Promise.resolve(response(wire(events)))});
  const controller=new AbortController();
  const pending=stream({endpoint:'/chat',message:'질문',signal:controller.signal});
  controller.abort();
  await assert.rejects(pending,{name:'AbortError'});
  wait=false;
  assert.equal((await stream({endpoint:'/chat',message:'재시도'})).answer,'한글 답변');
});
test('클라이언트 시간제한은 취소와 구분',async()=>{
  const stream=createAgentStream({fetchImpl:waitingFetch,timeoutMs:5});
  await assert.rejects(stream({endpoint:'/chat',message:'질문'}),{code:'CLIENT_TIMEOUT'});
});
test('근거 부족도 정상 완료이며 가격 문자열·null은 변환하지 않음', async()=>{
  const data={...evidence,status:'insufficient_collected_evidence',rows:[{provider:'P',product:'G',price:'4.5 ~ 6.0',gpu_count:null,source_url:'https://example.com/price',fetched_at:'2026-11-10'}]};
  const reply=await run([['result',{...result,data}],['done',{outcome:'completed'}]]);
  assert.equal(reply.evidence.rows[0].price,'4.5 ~ 6.0');
  assert.equal(reply.evidence.rows[0].gpu_count,null);
  assert.equal(reply.sources[0].title,'P · G');
  assert.deepEqual(sourcesFromEvidence({rows:[{source_url:'javascript:alert(1)'},null]}),[]);
});
test('Spring 응답은 HTTP와 success 모두 확인하고 상세 오류 유지',async()=>{
  assert.deepEqual(await readApiResponse(new Response(JSON.stringify({success:true,data:[]}))),[]);
  for(const status of [200,400]) {
    await assert.rejects(readApiResponse(new Response(JSON.stringify({success:false,data:null,error:{code:'INVALID_INPUT',message:'입력 오류',details:[{field:'gpu_model',reason:'필수'}]}}),{status})),error=>error.code==='INVALID_INPUT'&&error.details[0].field==='gpu_model'&&error.status===status);
  }
  await assert.rejects(readApiResponse(new Response('{broken')),error=>error.code==='INVALID_JSON_RESPONSE');
  await assert.rejects(readApiResponse(new Response(JSON.stringify({min_price:1}))),error=>error.code==='UNKNOWN_ERROR');
});
