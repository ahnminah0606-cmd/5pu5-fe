import test from 'node:test';
import assert from 'node:assert/strict';
import { newsSelectionText } from '../src/utils/newsSelection.js';
const article = { id: 'a', title: 'H200 공급 확대', model: 'H200', source: 'NVIDIA', date: '2026-12-08', url: 'https://example.com/h200', summary: '공급 지역을 확대했습니다.' };
test('선택한 기사 제목·모델·발행일·출처·링크·요약을 전달하고 중복 카드를 한 번만 담는다', () => {
 const text = newsSelectionText([article, article]);
 for (const key of ['title', 'model', 'source', 'date', 'url', 'summary']) assert.ok(text.includes(article[key]));
 assert.equal(text.split(article.title).length - 1, 1);
 assert.equal(newsSelectionText([]), '');
});
test('잘못된 기사나 URL은 추가하지 않고 긴 선택은 전송 한도를 지킨다', () => {
 assert.equal(newsSelectionText([null, { title: '' }]), '');
 assert.doesNotMatch(newsSelectionText([{ ...article, url: 'javascript:alert(1)' }]), /javascript/);
 const text = newsSelectionText(Array.from({ length: 20 }, (_, i) => ({ ...article, id: String(i), summary: '가'.repeat(400) })));
 assert.ok(text.length < 3000);
 assert.match(text, /일부만 담았습니다/);
 assert.match(text, /H200 공급 확대/);
});
