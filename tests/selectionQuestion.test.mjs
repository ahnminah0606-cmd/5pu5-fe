import test from 'node:test';
import assert from 'node:assert/strict';
import { selectionQuestion, selectionRequestText } from '../src/utils/selectionQuestion.js';
const base = { page: 'GPU 시장 가격', model: 'B300', currency: 'USD', sector: 'trend' };
test('선택 질문은 실제 관측 원문·조건·분석 요청을 함께 보낸다', () => {
 const text = 'B300 가격 추이\nOn-Demand\n2026-12-07: $7.00\nReserved · 3년';
 const prompt = selectionQuestion({ ...base, sector: 'offers', text });
 assert.ok(prompt.includes(text));
 assert.match(prompt, /가격 데이터의 흐름과 계약 유형별 차이/);
 assert.match(prompt, /B300 · USD/);
 assert.ok(prompt.length < 4000);
});
test('관측 없음은 가격 분석 결과나 원인을 생성하도록 요청하지 않는다', () => {
 const prompt = selectionQuestion({ ...base, text: '선택 범위에 관측값 없음' });
 assert.match(prompt, /관측값이 없는 이유와 확인할 조건/);
 assert.match(prompt, /원인은 추측하지/);
});

test('뉴스 선택 질문은 기사 원문 정보를 보존하고 현재 가격 화면 모델·통화를 섞지 않는다', () => {
 const text = 'H200 공급 확대\n출처: 뉴스 매체\n발행일: 2026-12-08';
 const prompt = selectionQuestion({ ...base, page: 'GPU 뉴스', text });
 assert.ok(prompt.includes(text));
 assert.match(prompt, /GPU 뉴스의 핵심 내용/);
 assert.doesNotMatch(prompt, /B300 · USD|가격 데이터의 흐름/);
});
test('검색 제출은 작성 중이던 다른 채팅을 자동 전송하지 않고 영역 선택은 사용자 질문을 보존한다', () => {
 assert.equal(selectionRequestText('아직 제출하지 않은 문구', { prompt: 'H100 가격을 설명해줘', autoSend: true }), 'H100 가격을 설명해줘');
 assert.equal(selectionRequestText('이 기사를 요약해줘', { prompt: '선택한 기사' }), '이 기사를 요약해줘\n\n선택한 기사');
});
