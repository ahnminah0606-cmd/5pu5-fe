import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { costReportFixture } from './fixtures/costReport.mjs';
import { canPrintCostReport, reportPresets, reportSelectedPrice } from '../src/utils/costReport.js';

const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/cost-report-sheet-`);
after(() => rm(directory, { recursive: true, force: true }));
await build({ stdin: { contents: `import {createElement} from 'react'; import {renderToStaticMarkup} from 'react-dom/server';
import Sheet from './src/components/CostReportSheet.jsx';
export const render=props=>renderToStaticMarkup(createElement(Sheet,props));`, resolveDir: process.cwd() },
  outfile: `${directory}/render.mjs`, bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', logLevel: 'silent' });
const { render } = await import(pathToFileURL(`${directory}/render.mjs`));

test('저장된 원가·선택 판매가·시장·환율을 그대로 쓰고 현재 값이나 전략 가격으로 재계산하지 않는다', () => {
  const record = costReportFixture();
  record.result.monthly_total_cost_krw = 9999.99;
  record.result.cost_per_gpu_hour_krw = 123.45;
  record.result.recommended_price_krw = 678.91;
  const html = render({ record, selected: reportPresets.full });
  for (const value of ['9,999.99원', '123.45', '678.91', '5,490', '1,316.8원/USD', '2026-12-08', '상품 58개', '사업자 27곳', '기록 #41']) assert.ok(html.includes(value), value);
  assert.equal(reportSelectedPrice(record), 5490);
  assert.match(html, /<time datetime="2026-12-09T02:30:00Z">/i, '원본 시각은 기계가 읽는 속성에 보존한다');
  const visibleTime = html.match(/<time[^>]*>([^<]*)<\/time>/)?.[1];
  assert.match(visibleTime, /11:30.*한국 시간/, '보이는 시각은 한국 시간으로 표시한다');
  assert.equal(visibleTime.includes('2026-12-09T02:30'), false);
});

test('선택한 본문만 포함하고 원가·판매가 요약·단위·이용 안내는 항상 남긴다', () => {
  const html = render({ record: costReportFixture(), selected: reportPresets.basic });
  for (const text of ['원가·판매가 요약', '검토 사항', 'KRW / GPU 1장 / 1시간', '내부 원가와 전략']) assert.ok(html.includes(text));
  for (const text of ['시장 가격 비교', '월 원가 내역', '청구서 대조', '산출 근거', '시장 집계 내역']) assert.equal(html.includes(`<h3>${text}</h3>`), false, text);
});

test('고객용 문서에는 내부 원가·이익률·청구서·시장 정보가 DOM에 포함되지 않는다', () => {
  const record = costReportFixture(); record.label = '내부 비밀 계획';
  const html = render({ record, audience: 'customer', selected: reportPresets.full, customerSelected: ['billing', 'service', 'terms'],
    customer: { name: '테스트 고객', supplier: '테스트 공급자', quantity: '3', service: '서울 리전 · 1개월', terms: '승인 후 확정' } });
  for (const value of ['테스트 고객', '테스트 공급자', '3장', '5,490원', '서울 리전', '승인 후 확정', '고객 제출용']) assert.ok(html.includes(value), value);
  for (const value of ['3,701.46', '25,340,000', '목표 이익률', '월 운영비', '청구서', '시장 중앙값', '내부 비밀 계획', '24장', '1,316.8', '기록 #41', '지역과 GPU 구성이']) assert.equal(html.includes(value), false, value);
});

test('고객용 선택 항목을 제외해도 상품·제안 단가·최종 협의 안내는 남는다', () => {
  const html = render({ record: costReportFixture(), audience: 'customer', customerSelected: [], customer: {} });
  assert.match(html, /제안 상품과 가격/); assert.match(html, /5,490원/); assert.match(html, /최종 협의 후 확정/);
  assert.doesNotMatch(html, /<h3>과금 기준|<h3>서비스 조건|<h3>견적 안내|24장/);
});

test('없는 시장·판매가·청구서 값을 예시 숫자나 권장가로 채우지 않는다', () => {
  const record = costReportFixture(); record.result.market = null; record.bill = null; record.selected_price_krw = null;
  const html = render({ record, selected: reportPresets.full });
  assert.match(html, /저장된 시장 스냅샷이 없습니다/); assert.match(html, /저장된 청구서 원본값이 없습니다/);
  assert.equal(reportSelectedPrice(record), null);
  assert.equal(canPrintCostReport(record, 'customer'), false);
  assert.equal(canPrintCostReport(record, 'internal'), true);
  assert.doesNotMatch(html, /12,642.70|16,136.06|1,440원/);
  assert.equal(canPrintCostReport(null, 'internal'), false);
});

test('청구서 원본과 최종값을 구분하며 미기재와 명시한 0원은 다르게 표시한다', () => {
  const html = render({ record: costReportFixture(), selected: ['cost', 'invoice'] });
  assert.match(html, /20,000,000원/); assert.match(html, /18,000,000원/);
  assert.match(html, /운영인건비<\/th><td>0원/);
  assert.match(html, /소프트웨어·라이선스<\/th><td>미기재/);
});

test('선택 기록이 없으면 숫자를 만들지 않고 기록 선택을 안내한다', () => {
  const html = render({ record: null, selected: reportPresets.full });
  assert.match(html, /분석할 원가 기록을 선택/);
  assert.doesNotMatch(html, /3,701|5,287|16,136/);
});
