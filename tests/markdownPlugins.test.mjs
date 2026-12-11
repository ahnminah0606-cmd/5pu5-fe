import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import { markdownRemarkPlugins } from '../src/utils/markdownPlugins.js';
import { remarkAgentAnswerSections, remarkAgentKeyTerms } from '../src/utils/agentAnswerSections.js';

const render = (text, plugins = markdownRemarkPlugins) => renderToStaticMarkup(React.createElement(ReactMarkdown, { remarkPlugins: plugins, skipHtml: true }, text));

test('닫는 ** 앞이 문장부호이고 뒤에 한글이 붙어도 굵게 표시한다', () => {
  const html = render('스팟 9,900원에 맞출 때 약 29.86% 할인으로 **62.61%**입니다. 할인 가능 범위는 **0~8,826.18원/GPU·시간(0~62.53%)**입니다.');
  assert.match(html, /<strong>62\.61%<\/strong>입니다/);
  assert.match(html, /<strong>0~8,826\.18원\/GPU·시간\(0~62\.53%\)<\/strong>입니다/);
  assert.doesNotMatch(html, /\*\*/);
});

test('물결표 하나는 그대로 두고 두 개일 때만 취소선으로 바꾼다', () => {
  const html = render('범위 $1.75~$2.10, ~~이전 가격~~');
  assert.match(html, /\$1\.75~\$2\.10/);
  assert.equal((html.match(/<del>/g) || []).length, 1);
  assert.match(html, /<del>이전 가격<\/del>/);
});

test('영문과 띄어 쓴 굵게는 이전과 같이 표시한다', () => {
  const html = render('**B300** 최저가는 **$5.42** 입니다.');
  assert.match(html, /<strong>B300<\/strong> 최저가는 <strong>\$5\.42<\/strong> 입니다/);
});

test('에이전트 답변 정리 플러그인과 함께 써도 굵게가 유지된다', () => {
  const plugins = [...markdownRemarkPlugins, remarkAgentAnswerSections, remarkAgentKeyTerms];
  const html = render('저장 견적 #1은 목표 매출총이익률 30%를 유지하면서 최대 62.53%까지 할인할 수 있습니다.\n\n할인 가능 범위는 **0~8,826.18원/GPU·시간(0~62.53%)**입니다.', plugins);
  assert.match(html, /<strong>0~8,826\.18원\/GPU·시간\(0~62\.53%\)<\/strong>입니다/);
  assert.doesNotMatch(html, /\*\*/);
});
