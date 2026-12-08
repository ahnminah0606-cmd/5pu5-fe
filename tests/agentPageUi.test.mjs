import test from 'node:test';
import assert from 'node:assert/strict';
import { pageStarterQuestions } from '../src/utils/agentQuestionCatalog.js';
import { workspaceAnswerText } from '../src/utils/agentSuggestions.js';

test('시작 질문은 현재 화면과 선택 모델에 맞는다', () => {
  const pages = ['prices','picker','comparison','favorites','cost','quote'];
  const lists = pages.map(page => pageStarterQuestions(page, 'H200'));
  assert.ok(lists.every(list => list.length >= 2 && list.every(q => q.prompt && q.label)));
  assert.equal(new Set(lists.map(list => list[0].label)).size, pages.length);
  assert.match(lists[0][0].prompt, /H200/);
});
test('실행 카드가 있을 때만 정형화된 계획을 한 번 표시한다', () => {
  const plan = '다음 화면 동작을 요청했어요.\n1. 원가 계산 화면 열기';
  const run = { status: 'completed', steps: [{type:'navigate',label:'원가 계산 화면 열기'}] };
  assert.equal(workspaceAnswerText(plan, run), '');
  assert.equal(workspaceAnswerText(plan), plan);
  const explanation = plan + '\n환율을 입력해 주세요.';
  assert.equal(workspaceAnswerText(explanation, run), explanation);
});
