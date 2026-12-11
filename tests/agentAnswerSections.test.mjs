import test from 'node:test';
import assert from 'node:assert/strict';
import { remarkAgentAnswerSections, remarkAgentKeyTerms, remarkAgentSupplyDetails, remarkAgentMarketOrder } from '../src/utils/agentAnswerSections.js';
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


test('원가 문단에서 주요 용어만 강조하며 링크와 코드 및 기존 강조는 보존한다', () => {
 const original='월 총원가와 실효 GPU 사용시간으로 시간당 원가를 계산해요. 월 총원가를 확인하세요.';
 const tree={children:[{type:'paragraph',children:[text(original),{type:'link',children:[text('월 총원가')]},{type:'inlineCode',value:'시간당 원가'}]}]};
 remarkAgentKeyTerms()(tree);
 const children=tree.children[0].children;
 assert.deepEqual(children.filter(n=>n.type==='strong').map(n=>n.children[0].value),['월 총원가','실효 GPU 사용시간','시간당 원가']);
 assert.equal(children.filter(n=>n.type==='text'||n.type==='strong').map(n=>n.value??n.children[0].value).join(''),original);
 assert.equal(children.at(-2).children[0].type,'text');assert.equal(children.at(-1).value,'시간당 원가');
});


test('공급 표와 상품별 조건만 접고 가격 표와 주의사항은 유지한다', () => {
 const paragraph=value=>({type:'paragraph',children:[text(value)]});
 const stockTable={type:'table',children:[]}, priceTable={type:'table',children:[]}, list={type:'list',children:[]};
 const tree={children:[paragraph('저장된 상품 조건별 공급 상태 (단위: 건)'),stockTable,paragraph('조회: B300'),priceTable,paragraph('공급·비교 조건'),list,paragraph('해석 한계')]};
 remarkAgentSupplyDetails()(tree);
 assert.equal(tree.children[0].data.hName,'details'); assert.equal(tree.children[0].children.at(-1),stockTable);
 assert.equal(tree.children[2],priceTable);assert.equal(tree.children[3].children.at(-1),list);assert.equal(tree.children[4].children[0].value,'해석 한계');
});


test('시장가격 답변의 가격표를 공급 상태보다 앞에 두고 원문 노드를 보존한다', () => {
 const p=value=>({type:'paragraph',children:[text(value)]});
 const stock={type:'table',children:[text('가격 구분')]}, prices={type:'table',children:[text('USD/GPU·시간')]};
 const scope=p('조회: B300 · current · 68개 가격 조건'), detail=p('리전 미확인');
 const tree={children:[stock,scope,prices,detail]};
 remarkAgentMarketOrder()(tree);
 assert.equal(tree.children[0].children[0].value,'조회된 상품 가격');assert.equal(tree.children[1],prices);assert.equal(tree.children[2],stock);assert.equal(tree.children[3],detail);assert.equal(tree.children[4].children.at(-1),scope);
});
test('시장 조회가 아닌 응답은 순서를 변경하지 않는다', () => {
 const table={type:'table',children:[text('USD/GPU·시간')]}, intro={type:'paragraph',children:[text('다른 답변')]}, tree={children:[intro,table]};
 remarkAgentMarketOrder()(tree);assert.deepEqual(tree.children,[intro,table]);
});

 test('단일 가격 표는 실제 값을 보존해 읽기 쉬운 목록으로 바꾼다', () => {
  const cell=value=>({type:'tableCell',children:[text(value)]});
  const tree={children:[{type:'paragraph',children:[text('조회: B300 · current')]},{type:'table',children:[{type:'tableRow',children:['#','사업자 / 상품','USD/GPU·시간','가격 성격'].map(cell)},{type:'tableRow',children:['1','CloudRift','7.0','집계 API 단가'].map(cell)}]}]};
  remarkAgentMarketOrder()(tree);
  const list=tree.children[1]; assert.equal(list.type,'list');
  assert.deepEqual(list.children.map(item=>item.children[0].children.map(n=>n.value ?? n.children[0].value).join('')),['사업자 / 상품: CloudRift','USD/GPU·시간: 7.0','가격 성격: 집계 API 단가']);
  assert.equal(tree.children[2].data.hName,'details');
 });
