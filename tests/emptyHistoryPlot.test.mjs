import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { countryHistoryDivider } from '../src/utils/countryHistoryNotice.js';
await mkdir('node_modules/.cache', { recursive: true });
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/empty-history-`);
after(() => rm(directory, { recursive: true, force: true }));
await build({ stdin: { contents: `import { createElement } from 'react'; import { renderToStaticMarkup } from 'react-dom/server';
import PriceHistoryPlot from './src/components/PriceHistoryPlot.jsx';
export const render = props => renderToStaticMarkup(createElement(PriceHistoryPlot, props));`, resolveDir: process.cwd() },
  outfile: `${directory}/render.mjs`, bundle: true, packages: 'external', format: 'esm', platform: 'node', jsx: 'automatic', logLevel: 'silent' });
const { render } = await import(pathToFileURL(`${directory}/render.mjs`));
const axisSeries = [{ id: 'on-demand', key: 'ON_DEMAND', label: 'On-Demand', color: '#2864ed', snapshotDate: '2026-11-12', rows: [{ date: '2026-11-09', median_price: 9.15 }] }];
test('기본·나란히 배치 모두 선을 숨겨도 1·3·6·12개월의 눈금·날짜·영역을 유지', () => {
  for (const compact of [false, true]) {
  for (const months of [1, 3, 6, 12]) {
    const props = { axisSeries, snapshotDate: '2026-11-12', months, compact, description: 'B300 시장 가격 추이' };
    const visible = render({ ...props, series: axisSeries });
    const hidden = render({ ...props, series: [] });
    assert.ok(hidden.includes(`viewBox="0 0 760 ${compact ? 230 : 340}"`));
    assert.ok(hidden.includes(`y="${compact ? 210 : 320}"`));
    assert.match(hidden, /aria-label="B300 시장 가격 추이"/);
    assert.equal((hidden.match(/<line /g) || []).length, 5);
    assert.deepEqual(hidden.match(/<text[^>]*>[^<]*<\/text>/g), visible.match(/<text[^>]*>[^<]*<\/text>/g));
    assert.doesNotMatch(hidden, /data-series-id|표시할 가격 이력이 없어요/);
  }
  }
});
test('실제 조회 데이터까지 없을 때는 기존 데이터 없음 안내 유지', () => {
  const html = render({ series: [], axisSeries: [], months: 3, snapshotDate: null, description: 'B300 시장 가격 추이' });
  assert.match(html, /표시할 가격 이력이 없어요/);
  assert.doesNotMatch(html, /<svg/);
});
test('상품 비교의 빈 프레임은 축만 유지하고 없는 시계열 선을 만들지 않음', () => {
  const html = render({ series: [], axisSeries: [], months: 3, snapshotDate: null, compact: true, keepEmptyFrame: true, description: '선택 상품 가격 추이' });
  assert.match(html, /viewBox="0 0 760 230"/);
  assert.equal((html.match(/<line /g) || []).length, 5);
  assert.doesNotMatch(html, /data-series-id|favorite-current-point/);
});

test('11/24 기준은 같은 관측 경로를 클립해 앞 점선·뒤 실선만 표시한다', () => {
  const series=[{id:'external:ON_DEMAND',key:'ON_DEMAND',label:'외부 주간',external:true,interval:'weekly',color:'#36f',rows:[
    {date:'2026-11-16',median_price:9},{date:'2026-11-23',median_price:9},{date:'2026-11-30',median_price:10}]}];
  const html=render({series,months:1,snapshotDate:'2026-12-10',lineStyleBoundary:'2026-11-24',description:'시장 가격'});
  const before=html.match(/<path data-series-before="external:ON_DEMAND"[^>]+>/)[0];
  const after=html.match(/<path data-series-id="external:ON_DEMAND"[^>]+>/)[0];
  assert.match(before,/stroke-dasharray="3 5"/);
  assert.doesNotMatch(after,/stroke-dasharray/);
  assert.equal(before.match(/ d="([^"]*)"/)[1],after.match(/ d="([^"]*)"/)[1]);
  assert.doesNotMatch(html,/data-history-boundary=/);
  assert.doesNotMatch(html,/>11\/24<\/text>/);
  assert.doesNotMatch(html,/&quot;date&quot;:&quot;2026-11-24&quot;/,'기준일에 관측값을 만들지 않는다');
});
test('조회 기간 밖의 11/24 세로선은 표시하지 않고 다른 그래프의 기존 경로는 유지한다', () => {
  const props={series:[{...axisSeries[0],snapshotDate:'2027-02-01',rows:[{date:'2027-01-20',median_price:9}]}],months:1,snapshotDate:'2027-02-01',lineStyleBoundary:'2026-11-24',keepEmptyFrame:true};
  assert.doesNotMatch(render(props),/data-history-boundary=/);
  assert.doesNotMatch(render({...props,lineStyleBoundary:null}),/data-series-before=/);
});

test('11/24 세로 구분선은 해당 날짜의 실제 x 좌표에만 표시하고 선 스타일은 바꾸지 않는다',()=>{
 const series=[{id:'ON_DEMAND',key:'ON_DEMAND',label:'시장',solid:true,color:'#36f',rows:[{date:'2026-11-24',median_price:9},{date:'2026-12-01',median_price:10}]}];
 const html=render({series,months:1,snapshotDate:'2026-12-10',dividerDate:'2026-11-24'});
 const divider=html.match(/<line data-history-divider="2026-11-24"[^>]+>/)[0];
 const x=divider.match(/x1="([^"]+)"/)[1];
 assert.match(divider,new RegExp('x2="'+x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'"'));
 assert.ok(html.includes('d="M'+x+','));
 assert.doesNotMatch(html,/data-series-before/);
 assert.doesNotMatch(render({series,months:1,snapshotDate:'2027-02-01',dividerDate:'2026-11-24',keepEmptyFrame:true}),/data-history-divider/);
});

test('판매처 축은 표시 가격 최저·최고에 0.5 여백을 두고 높이는 유지한다', () => {
  const series = [{ ...axisSeries[0], rows: [{ date: '2026-11-09', median_price: 9 }, { date: '2026-11-10', median_price: 10.5 }] }];
  const props = { series, months: 1, snapshotDate: '2026-11-12', minPlotHeight: 460, priceTickStep: 0.5, priceRangePadding: 0.5 };
  const html = render(props);
  assert.match(html, /\$8\.5/);
  assert.match(html, /\$11\.0/);
  assert.doesNotMatch(html, /\$0\.0/);
  assert.match(html, /viewBox="0 0 760 460"/);
  const flat = render({ ...props, series: [{ ...series[0], rows: [{ date: '2026-11-09', median_price: 3 }] }] });
  assert.match(flat, /\$2\.5/);
  assert.match(flat, /\$3\.5/);
  assert.match(flat, /viewBox="0 0 760 460"/);
});

 test('판매처 이력이 없으면 0.5 눈금 대신 기본 다섯 눈금을 표시한다', () => {
  const html = render({ series: [], months: 1, snapshotDate: '2026-12-10', keepEmptyFrame: true, minPlotHeight: 460, priceTickStep: 0.5, priceRangePadding: 0.5 });
  assert.equal((html.match(/<line /g) || []).length, 5);
  assert.match(html, /\$2\.5/);
  assert.doesNotMatch(html, /\$0\.5/);
});

test('국내 선택에서는 세로선을 숨기고 전체 국가에서는 표시한다', () => {
  const series = [{...axisSeries[0], snapshotDate:'2026-12-10', rows:[{date:'2026-12-01',median_price:9.09},{date:'2026-12-02',median_price:9.09}]}];
  const props = {series, months:1, snapshotDate:'2026-12-10'};
  assert.doesNotMatch(render({...props,...countryHistoryDivider('KR','2026-11-24')}), /data-history-divider/);
  assert.match(render({...props,...countryHistoryDivider('all','2026-11-24')}), /data-history-divider="2026-11-24"/);
});
