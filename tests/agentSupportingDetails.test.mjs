import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { remarkAgentSupportingDetails } from '../src/utils/agentSupportingDetails.js';
const render = text => renderToStaticMarkup(React.createElement(ReactMarkdown,{remarkPlugins:[remarkGfm,remarkAgentSupportingDetails],skipHtml:true},text));
test('가격 미공개 상품의 수량 미확인 문구와 명시된 장수는 답변 본문에 유지된다', () => {
 const html = render('**시간당 비교가가 없는 상품** · 2건 (가격 통계 제외)\n\n- Provider / H100 · 수량 미확인 · 개별 견적\n- Provider / H200 · 8장 · 개별 견적\n\n**근거**\n출처 확인');
 assert.match(html, /H100 · 수량 미확인/);
 assert.match(html, /H200 · 8장/);
 assert.ok(html.indexOf('수량 미확인') < html.indexOf('<details>'));
 assert.doesNotMatch(html, /null장|None장|undefined장|H100 · 1장/);
});
test('근거와 한계만 하나로 접고 가격표·결론은 본문에 남긴다',()=>{
 const html=render('## 요약\n가격은 $5입니다.\n\n|상품|가격|\n|---|---|\n|테스트|$5|\n\n## 근거\n- [공식 출처](https://example.com)\n\n## 한계\n리전은 미확인입니다.\n\n## 결론\n조건을 확인해 주세요.');
 assert.equal((html.match(/<details>/g)||[]).length,1);
 assert.ok(html.includes('<summary>근거와 한계</summary>'));assert.ok(!html.includes('<details open'));
 assert.ok(html.indexOf('<table>')<html.indexOf('<details>'));assert.ok(html.indexOf('조건을 확인해 주세요.')<html.indexOf('<details>'));
 assert.ok(html.indexOf('https://example.com')>html.indexOf('<details>'));assert.ok(html.includes('리전은 미확인입니다.'));
});
test('굵은 독립 제목도 지원하되 코드 속 제목·일반 경고·HTML은 숨기거나 실행하지 않는다',()=>{
 const html=render('확인할 점: 재고를 확인하세요.\n\n```text\n## 한계\n```\n\n**근거**\n수집 시각\n\n**한계**\n표본 부족\n\n**제안**\n실제 금액');
 assert.ok(html.indexOf('재고를 확인하세요.')<html.indexOf('<details>'));
 assert.ok(html.indexOf('<pre>')<html.indexOf('<details>'));assert.ok(html.indexOf('실제 금액')<html.indexOf('<details>'));
 assert.equal((html.match(/<details>/g)||[]).length,1);assert.ok(html.includes('수집 시각'));assert.ok(html.includes('표본 부족'));
 const plain=render('근거가 부족합니다.\n\n<script>alert(1)</script>');assert.ok(!plain.includes('<details>'));assert.ok(!plain.includes('<script>'));
});
