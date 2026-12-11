import test from 'node:test';
import assert from 'node:assert/strict';
import { remarkAgentAnswerSections } from '../src/utils/agentAnswerSections.js';
const text = value => ({type:'text', value});
const label = value => ({type:'strong',children:[text(value)]});
test('연속된 조회·판정·데이터 범위를 각 문단으로 분리하고 내용을 보존한다', () => {
 const tree={children:[{type:'paragraph',children:[label('조회:'),text(' GB200\n'),label('판정:'),text(' 표본 없음\n'),label('데이터 범위:'),text(' PostgreSQL 조회.')]}]};
 const before=tree.children[0].children.flatMap(n=>n.children||[n]).map(n=>n.value).join('');
 remarkAgentAnswerSections()(tree);
 assert.equal(tree.children.length,3);
 assert.equal(tree.children.flatMap(n=>n.children).flatMap(n=>n.children||[n]).map(n=>n.value).join(''),before);
});
test('코드 블록과 일반 굵은 글씨는 변경하지 않는다', () => {
 const tree={children:[{type:'code',value:'**조회:**'},{type:'paragraph',children:[text('가격 '),label('중앙값'),text(' 10달러')]}]};
 remarkAgentAnswerSections()(tree); assert.equal(tree.children.length,2);assert.equal(tree.children[1].children.length,3);
});
