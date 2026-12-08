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
test('UnpricedOffer의 미확인 수량은 null로 보존하고 AI의 수량 표시를 그대로 전달한다', async () => {
  const unpriced = count => ({ provider: 'Provider', product: 'H100', gpu_count: count,
    billing_type: 'custom', contract_months: null, region: null,
    availability_label: '실시간 재고 미확인', source_url: 'https://example.com/quote', fetched_at: '2026-12-08' });
  for (const [count, label] of [[null, '수량 미확인'], [8, '8장']]) {
    const data = { ...evidence, status: 'insufficient_collected_evidence', unpriced_offers: [unpriced(count)] };
    const answer = `**시간당 비교가가 없는 상품**\n\n- Provider / H100 · ${label} · 개별 견적`;
    const reply = await run([['result', { ...result, answer, data }], ['done', { outcome: 'completed' }]], undefined, 1);
    assert.equal(reply.evidence.unpriced_offers[0].gpu_count, count);
    assert.equal(reply.answer, answer);
    assert.doesNotMatch(reply.answer, /null장|None장|undefined장/);
  }
});
test('Spring 응답은 HTTP와 success 모두 확인하고 상세 오류 유지',async()=>{
  assert.deepEqual(await readApiResponse(new Response(JSON.stringify({success:true,data:[]}))),[]);
  for(const status of [200,400]) {
    await assert.rejects(readApiResponse(new Response(JSON.stringify({success:false,data:null,error:{code:'INVALID_INPUT',message:'입력 오류',details:[{field:'gpu_model',reason:'필수'}]}}),{status})),error=>error.code==='INVALID_INPUT'&&error.details[0].field==='gpu_model'&&error.status===status);
  }
  await assert.rejects(readApiResponse(new Response('{broken')),error=>error.code==='INVALID_JSON_RESPONSE');
  await assert.rejects(readApiResponse(new Response(JSON.stringify({min_price:1}))),error=>error.code==='UNKNOWN_ERROR');
});

// # 2026-11-16 | AI feat/47-chat-suggestions SSE v1 확장
 test('result의 연관 질문·메모리 초기화 사유를 완료 결과에 보존', async () => {
  const questions = ['B300 verda 12개월 약정 가격을 비교해줘.', 'B300 전체 사업자 온디맨드 가격을 비교해줘.'];
  const value = await run([['result', { ...result, suggested_questions: questions, memory_reset_reason: 'turn_limit' }], ['done', { outcome: 'completed' }]]);
  assert.deepEqual(value.suggestedQuestions, questions); assert.equal(value.memoryResetReason, 'turn_limit');
});
 test('추천이 비었거나 이전 서버가 필드를 생략하면 빈 배열 유지, 중복 문구는 한 번 표시', async () => {
  for (const suggested_questions of [[], undefined, null]) {
    const value = await run([['result', { ...result, suggested_questions }], ['done', { outcome: 'completed' }]]);
    assert.deepEqual(value.suggestedQuestions, []);
  }
  const value = await run([['result', { ...result, suggested_questions: [' 질문 ', '질문'] }], ['done', { outcome: 'completed' }]]);
  assert.deepEqual(value.suggestedQuestions, ['질문']);
});
 test('전송 불가능한 추천·잘못된 메모리 상태를 정상 완료로 처리하지 않음', async () => {
  for (const fields of [{ suggested_questions: '질문' }, { suggested_questions: [''] }, { suggested_questions: [123] }, { suggested_questions: ['1', '2', '3', '4'] }, { suggested_questions: ['한'.repeat(4001)] }, { memory_reset_reason: 'other' }]) {
    await assert.rejects(run([['result', { ...result, ...fields }], ['done', { outcome: 'completed' }]]), /형식/);
  }
});
 test('추천이 도착해도 완료 전 끊김·실패면 성공 결과를 반환하지 않음', async () => {
  const value = { ...result, suggested_questions: ['다음 질문'] };
  await assert.rejects(run([['result', value]]), /완료 전에/);
  await assert.rejects(run([['result', value], ['error', { code: 'AGENT_ERROR', message: '실패' }], ['done', { outcome: 'failed' }]]), /실패/);
});
 test('새 HTTP 400 공통 오류의 code·message·details를 보존', async () => {
  const detail = { code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.', details: [{ field: 'message', reason: '필수 입력값입니다.' }] };
  const stream = createAgentStream({ fetchImpl: async () => new Response(JSON.stringify({ success: false, data: null, error: detail }), { status: 400 }) });
  await assert.rejects(stream({ endpoint: '/chat', message: '질문' }), error => error.status === 400 && error.code === detail.code && error.message === detail.message && error.details[0].field === 'message');
});

test('실제 채팅은 Bearer를 붙이고 본문과 SSE 계약은 바꾸지 않는다', async () => {
  let init;
  const stream = createAgentStream({ requireAuth: true, getAccessToken: () => 'synthetic-token', fetchImpl: async (_url, options) => { init = options; return response(wire(events)); } });
  await stream({ endpoint: '/api/v1/chat/stream', message: '질문' });
  assert.equal(init.headers.Authorization, 'Bearer synthetic-token');
  assert.equal(init.credentials, 'omit'); assert.deepEqual(JSON.parse(init.body), { message: '질문' });
});
test('ingress 401은 빈 본문·HTML이어도 JSON을 읽지 않고 인증 만료로 처리한다', async () => {
  for (const body of ['', '<html>Unauthorized</html>']) {
    let invalidated, parsed = false;
    const stream = createAgentStream({ requireAuth: true, getAccessToken: () => 'expired', onUnauthorized: token => { invalidated = token; }, fetchImpl: async () => {
      const res = new Response(body, { status: 401 }); res.json = async () => { parsed = true; throw new Error('must not parse'); }; return res;
    } });
    await assert.rejects(stream({ endpoint: '/api/v1/chat/stream', message: '질문' }), err => err.status === 401 && err.code === 'UNAUTHORIZED');
    assert.equal(parsed, false); assert.equal(invalidated, 'expired');
  }
  let calls = 0;
  const missing = createAgentStream({ requireAuth: true, fetchImpl: async () => { calls++; } });
  await assert.rejects(missing({ endpoint: '/api/v1/chat/stream', message: '질문' }), err => err.status === 401);
  assert.equal(calls, 0);
});

 test('계산 미리보기·개인 데이터 결과는 정상 완료하고 알 수 없는 status는 거부', async () => {
  for (const status of ['calculation_preview', 'personal_data']) {
    const data = { ...evidence, status };
    const reply = await run([['result', { ...result, data }], ['done', { outcome: 'completed' }]]);
    assert.deepEqual(reply.evidence, data);
    assert.equal(reply.answer, result.answer);
  }
  await assert.rejects(run([['result', { ...result, data: { ...evidence, status: 'unknown_status' } }], ['done', { outcome: 'completed' }]]), /형식/);
});

test('ingress 401 뒤 새 토큰을 받으면 같은 질문을 한 번만 다시 보내고, 또 401이면 로그아웃시킨다', async () => {
  let token = 'old', invalidated = null; const seen = [];
  const renewAccessToken = async () => { token = 'new'; return 'new'; };
  const stream = createAgentStream({ requireAuth: true, getAccessToken: () => token, renewAccessToken, fetchImpl: async (_url, options) => { seen.push([options.headers.Authorization, options.body]);
    return options.headers.Authorization === 'Bearer new' ? response(wire(events)) : new Response('<html>401</html>', { status: 401 }); } });
  await stream({ endpoint: '/api/v1/chat/stream', message: '질문' });
  assert.deepEqual(seen, [['Bearer old', '{"message":"질문"}'], ['Bearer new', '{"message":"질문"}']]);
  token = 'old'; let count = 0;
  const denied = createAgentStream({ requireAuth: true, getAccessToken: () => token, onUnauthorized: value => { invalidated = value; }, renewAccessToken, fetchImpl: async () => { count++; return new Response('', { status: 401 }); } });
  await assert.rejects(denied({ endpoint: '/api/v1/chat/stream', message: '질문' }), err => err.status === 401); assert.equal(count, 2); assert.equal(invalidated, 'new');
});

test('이전 운영 AI에는 화면 필드를 빼고 대화와 질문을 유지하며 새 AI 연결은 명시적으로 켠다', async () => {
  const bodies = [];
  const stream = createAgentStream({ fetchImpl: async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return response(wire(events));
  } });
  const viewContext = { page: 'prices', filters: { model: 'B300' } };
  const options = { endpoint: '/chat', message: 'B300 가격 알려 줘', conversationId: rid, viewContext };
  const oldReply = await stream({ ...options, workspaceEnabled: false });
  assert.deepEqual(bodies[0], { message: options.message, conversation_id: rid });
  assert.equal(oldReply.answer, '한글 답변');
  await stream({ ...options, workspaceEnabled: true });
  assert.deepEqual(bodies[1], { message: options.message, conversation_id: rid, view_context: viewContext });
});

test('빈 추가 확인 응답은 답변 완료로 처리하지 않고 재시도 가능한 오류로 남긴다', async () => {
  await assert.rejects(run([['result', { ...result, answer: '추가로 확인할 항목은 없습니다.', data: { ...evidence, missing_fields: [] } }], ['done', { outcome: 'completed' }]]), { code: 'EMPTY_CLARIFICATION' });
});
