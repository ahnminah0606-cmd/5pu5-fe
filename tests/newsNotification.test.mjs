import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { newsNotification, notificationAge } from '../src/utils/newsNotification.js';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const now = Date.parse('2026-12-09T06:10:00Z');
const item = { id: 12, read: false, createdAt: '2026-12-09T15:00:00+09:00', keywords: ['H100'],
  article: { id: '42', title: 'AWS expands H100 availability', source: 'Example News', url: 'https://example.com/news', date: '2025-01-01' } };

test('관심 키워드·같은 기사의 한국어 요약·매체·알림 생성 시각으로 구성한다', () => {
  const copy = newsNotification(item, [{ id: '42', title: item.article.title, summary: 'AWS가 H100 제공 지역을 확대했어요.' }], now);
  assert.equal(copy.heading, 'H100 관련 새 소식');
  assert.equal(copy.description, 'AWS가 H100 제공 지역을 확대했어요.');
  assert.equal(copy.keywordLabel, '관심 키워드 H100');
  assert.equal(copy.source, 'Example News'); assert.equal(copy.age, '10분 전');
});

test('한국어 요약이 없으면 서버 한국어 제목을 사용하고 다른 기사의 내용은 섞지 않는다', () => {
  const localized = { ...item, article: { ...item.article, title: 'AWS, H100 제공 지역 확대' } };
  assert.equal(newsNotification(localized, [{ id: '99', summary: 'H100 가격이 인하됐어요.' }], now).description, localized.article.title);
  assert.equal(newsNotification(item, [{ id: '42', summary: 'AWS expands GPU access' }], now).description, '관심 키워드가 포함된 새 기사예요.');
});

test('영문 원제목만 있으면 한국어 내용을 지어내지 않고 원제목은 보존한다', () => {
  const copy = newsNotification(item, [], now);
  assert.equal(copy.description, '관심 키워드가 포함된 새 기사예요.');
  assert.equal(copy.originalTitle, item.article.title);
});

test('여러 키워드는 중복을 제거하고 제목은 짧게, 메타는 전체를 표시한다', () => {
  const copy = newsNotification({ ...item, keywords: [' H100 ', 'AWS', '가격', 'H100'] }, [], now);
  assert.equal(copy.heading, 'H100, AWS 외 1개 관련 새 소식');
  assert.equal(copy.keywordLabel, '관심 키워드 H100, AWS, 가격');
});

test('경과 시간은 분·시간·일로 표시하며 잘못된 시각과 시간대 없는 값은 숨긴다', () => {
  assert.equal(notificationAge('2026-12-09T06:09:50Z', now), '방금 전');
  assert.equal(notificationAge('2026-12-09T04:10:00Z', now), '2시간 전');
  assert.equal(notificationAge('2026-12-07T06:10:00Z', now), '2일 전');
  assert.equal(notificationAge(null, now), null);
  assert.equal(notificationAge('2026-12-09T06:00:00', now), null);
  assert.equal(notificationAge('invalid', now), null);
  assert.ok(!notificationAge('2026-12-10T06:00:00Z', now).includes('전'));
});

const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/news-notification-`);
after(() => rm(directory, { recursive: true, force: true }));
await build({ stdin: { contents: `import {createElement} from 'react'; import {renderToStaticMarkup} from 'react-dom/server';
import Item from './src/components/NewsAlertItem.jsx';
export const render=props=>renderToStaticMarkup(createElement(Item,props));
export const element=props=>Item(props);`, resolveDir: process.cwd() },
  outfile: `${directory}/render.mjs`, bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', logLevel: 'silent' });
const { render, element } = await import(pathToFileURL(`${directory}/render.mjs`));

test('실제 알림은 3줄 정보와 원문 링크·원제목을 유지하고 클릭 시 알림 번호로 읽음 처리한다', () => {
  const articles = [{ id: '42', summary: 'AWS가 H100 제공 지역을 확대했어요.' }], calls = [];
  const html = render({ item, articles, now });
  assert.ok(html.includes('H100 관련 새 소식'));
  assert.ok(html.includes('AWS가 H100 제공 지역을 확대했어요.'));
  assert.ok(html.includes('관심 키워드 H100'));
  assert.ok(html.includes('10분 전'));
  assert.ok(html.toLowerCase().includes(`datetime="${item.createdAt.toLowerCase()}"`));
  assert.ok(html.includes(`title="${item.article.title}"`));
  const link = element({ item, articles, now, onRead: id => calls.push(id) }).props.children;
  assert.equal(link.props.href, item.article.url); assert.equal(link.props.target, '_blank');
  link.props.onClick(); assert.deepEqual(calls, [12]);
});

test('수집한 제목·요약은 HTML로 실행하지 않고 텍스트로만 표시한다', () => {
  const html = render({ item: { ...item, read: true }, articles: [{ id: '42', summary: '<script>한글</script>' }], now });
  assert.ok(html.includes('&lt;script&gt;한글&lt;/script&gt;'));
  assert.ok(!html.includes('<script>')); assert.ok(html.includes('data-read="true"'));
});
