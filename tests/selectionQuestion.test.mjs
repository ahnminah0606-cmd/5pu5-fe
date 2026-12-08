import test from 'node:test';
import assert from 'node:assert/strict';
import { selectionQuestion } from '../src/utils/selectionQuestion.js';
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
