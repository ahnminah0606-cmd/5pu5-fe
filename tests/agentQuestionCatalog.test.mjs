import test from 'node:test';
import assert from 'node:assert/strict';
import { agentQuestionCatalog, agentEntryQuestions, agentEntryQuestion, agentFollowupQuestions, agentConversationModel } from '../src/utils/agentQuestionCatalog.js';
import { visibleSuggestions } from '../src/utils/agentSuggestions.js';
test('팀의 다섯 주제와 시장가격 세부 질문을 선택 모델에 맞게 구성한다',()=>{
 const list=agentQuestionCatalog('H200');assert.equal(list.length,8);
 assert.deepEqual(agentEntryQuestions.map(q=>q.id),['market','cheapest','quote']);
 assert.ok(agentEntryQuestions.every(q=>!q.label.includes('H200') && !q.label.includes('B300')));
 assert.ok(list.every(q=>q.prompt.includes('H200')));
 assert.match(list.find(q=>q.id==='contract').prompt,/3년·5년/);
 assert.match(list.find(q=>q.id==='correlation').prompt,/상관관계와 인과관계를 구분/);
 assert.match(list.find(q=>q.id==='delisted').prompt,/단종 근거가 없으면/);
});
test('시장가격 답변 뒤 분포·최저가·변동으로 이어지고 이미 보낸 질문은 제외한다',()=>{
 const market=agentQuestionCatalog('B300')[0];const messages=[{role:'user',content:market.prompt}];
 const next=agentFollowupQuestions('B300',messages);
 assert.deepEqual(next.map(q=>q.id),['range','cheapest','change']);
 messages.push({role:'user',content:next[0].prompt});
 assert.ok(agentFollowupQuestions('B300',messages).every(q=>q.id!=='market' && q.id!=='range'));
});
test('AI 연관 질문은 유지하고 빈 응답에만 팀 질문을 쓰며 완료 전에는 표시하지 않는다',()=>{
 const fallback=agentQuestionCatalog('B300').slice(0,3);const message={id:'reply',status:'completed',suggestedQuestions:[]};
 assert.equal(visibleSuggestions(message,'reply',false,fallback),fallback);
 const server=['서버 질문'];assert.equal(visibleSuggestions({...message,suggestedQuestions:server},'reply',false,fallback),server);
 for(const status of ['failed','cancelled','streaming'])assert.deepEqual(visibleSuggestions({...message,status},'reply',false,fallback),[]);
 assert.deepEqual(visibleSuggestions(message,'old',false,fallback),[]);assert.deepEqual(visibleSuggestions(message,'reply',true,fallback),[]);
});

test('질문 속 모델은 상단 선택보다 우선하고 모델 전환·후속 대화에서도 유지된다',()=>{
 const messages=[{role:'user',content:'B300 시장가격 알려줘'},{role:'assistant',content:'답변'},{role:'user',content:'gb300 가격 알려줘'}];
 assert.equal(agentConversationModel('B300',messages),'GB300 NVL72');
 assert.ok(agentFollowupQuestions('B300',messages).every(q=>q.prompt.includes('GB300 NVL72')));
 messages.push({role:'user',content:'그럼 최저가는?'});
 assert.equal(agentConversationModel('H100',messages),'GB300 NVL72');
 messages.push({role:'user',content:'이제 H200은?'});assert.equal(agentConversationModel('B300',messages),'H200');
 assert.equal(agentConversationModel('H100',[]),'H100');
});
test('복수 모델·미지원 모델·잘못된 모델명은 단일 모델 연계 질문으로 바꾸지 않는다',()=>{
 for(const content of ['B300과 GB300 비교','GB3000 가격','A100 가격','GB300 NVL73 가격']) {
  const messages=[{role:'user',content}];assert.equal(agentConversationModel('B300',messages),null);assert.deepEqual(agentFollowupQuestions('B300',messages),[]);
 }
 assert.equal(agentConversationModel('B300',[{role:'user',content:'H100은 H100 가격으로 봐줘'}]),'H100');
 assert.equal(agentConversationModel('H100',[{role:'user',content:'GB 300 NVL 72의 가격은?'}]),'GB300 NVL72');
});

test('목적 선택만으로 특정 모델 질문을 만들지 않고 고른 모델과 목적을 함께 사용한다',()=>{
 assert.equal(agentEntryQuestion(null,'market'),null);assert.equal(agentEntryQuestion('H100','unknown'),null);
 assert.match(agentEntryQuestion('GB300 NVL72','market').prompt,/GB300 NVL72/);
 assert.match(agentEntryQuestion('H200','cheapest').prompt,/H200의 사업자별 가격/);
 assert.match(agentEntryQuestion('H100','quote').prompt,/내 원가 기록/);
});
