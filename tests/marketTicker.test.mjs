import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/market-ticker-`);
after(() => rm(directory, { recursive: true, force: true }));
await writeFile(`${directory}/hooks.mjs`, `
let slots=[],index=0,pending=[],dirty=false;
export const reset=()=>{slots.forEach(s=>s?.cleanup?.());slots=[];index=0;pending=[];};
export const begin=()=>{index=0;dirty=false;};
export const flush=()=>{const jobs=pending;pending=[];jobs.forEach(fn=>fn());return dirty;};
export function useState(initial){const key=index++;if(!(key in slots))slots[key]=typeof initial==='function'?initial():initial;return [slots[key],v=>{const next=typeof v==='function'?v(slots[key]):v;if(!Object.is(next,slots[key])){slots[key]=next;dirty=true;}}];}
const same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
export function useEffect(fn,deps){const key=index++,old=slots[key];if(!same(old?.deps,deps)){old?.cleanup?.();const entry=slots[key]={deps};pending.push(()=>{entry.cleanup=fn();});}}
`);
await writeFile(`${directory}/fixtures.mjs`, `
export const priceDataMode='api';
export const getPublicSettings=()=>({costApiBaseUrl:'/api/v1'});
export const fetchUsdKrw=async()=>null;
let states={},currency='USD';export const calls=[];
export const setup=(value,unit='USD')=>{states=value;currency=unit;calls.length=0;};
export const useChartCurrency=()=>({currency});
export default function usePriceData(resource,query,options){calls.push({resource,query,options});return states[query.gpu_model]||{status:'success',data:{median:null}};}
`);
await build({ entryPoints: ['src/components/MarketSnapshot.jsx'], outfile: `${directory}/snapshot.mjs`, bundle: true,
  format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, logLevel: 'silent',
  plugins: [{ name: 'ticker-fixtures', setup(builder) {
    builder.onResolve({ filter: /^react$/ }, args => /\/(MarketSnapshot\.jsx|useMarketTicker\.js)$/.test(args.importer) ? { path: `${directory}/hooks.mjs`, external: true } : undefined);
    builder.onResolve({ filter: /(?:usePriceData|priceApi|publicSettings|fxApi|ChartCurrencyToggle)\.(?:js|jsx)$/ }, () => ({ path: `${directory}/fixtures.mjs`, external: true }));
  } }],
});
const hooks = await import(pathToFileURL(`${directory}/hooks.mjs`));
const fixture = await import(pathToFileURL(`${directory}/fixtures.mjs`));
const { default: Snapshot } = await import(pathToFileURL(`${directory}/snapshot.mjs`));
const previousWindow = globalThis.window, previousDocument = globalThis.document;
const timers = new Map(); let sequence = 0;
const listeners = new Set();
const media = { matches: false, addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) };
globalThis.window = { matchMedia: () => media, setInterval: (fn, ms) => { const id = ++sequence; timers.set(id, { fn, ms }); return id; }, clearInterval: id => timers.delete(id) };
globalThis.document = { hidden: false };
after(() => { globalThis.window = previousWindow; globalThis.document = previousDocument; });
afterEach(() => { hooks.reset(); timers.clear(); listeners.clear(); media.matches = false; document.hidden = false; fixture.setup({}); });
const nodes = node => !node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
const text = node => node == null || typeof node === 'boolean' ? '' : typeof node === 'object' ? [node.props?.children].flat(Infinity).map(text).join('') : String(node);
const visibleQuote = tree => nodes(tree).find(node => node.type?.name === 'ModelQuote' && node.props.visible);
const controls = tree => nodes(tree).find(node => node.props?.className === 'market-snapshot-price');
const pause = tree => nodes(tree).find(node => node.props?.className === 'market-ticker-control');
const tick = () => [...timers.values()].forEach(timer => timer.fn());
function setup(props = {}) {
  let current = { active: true, model: 'B300', models: ['B300', 'H100', 'H200'], ...props };
  const render = () => {
    for (let attempt = 0; attempt < 12; attempt++) { hooks.begin(); const tree = Snapshot(current); if (!hooks.flush()) return tree; }
    throw new Error('시세 표시가 안정되지 않았어요.');
  };
  return { render, change: values => { current = { ...current, ...values }; } };
}

test('시세는 4초 간격으로 모델을 순환하고 클릭으로 넘겨도 선택 모델 prop을 바꾸지 않는다', () => {
  const view = setup(); let tree = view.render(); assert.equal(visibleQuote(tree).props.model, 'B300');
  assert.deepEqual([...timers.values()].map(timer => timer.ms), [4000]);
  tick(); tree = view.render(); assert.equal(visibleQuote(tree).props.model, 'H100');
  tick(); tree = view.render(); assert.equal(visibleQuote(tree).props.model, 'H200');
  visibleQuote(tree).props.onNext(); tree = view.render(); assert.equal(visibleQuote(tree).props.model, 'B300');
  view.change({ model: 'H200' }); tree = view.render(); assert.equal(visibleQuote(tree).props.model, 'H200');
});

test('호버와 키보드 포커스는 독립적으로 자동 전환을 멈추고 일시정지도 유지한다', () => {
  const view = setup(); let tree = view.render(); controls(tree).props.onMouseEnter(); controls(tree).props.onFocus();
  tree = view.render(); assert.equal(timers.size, 0);
  controls(tree).props.onMouseLeave(); tree = view.render(); assert.equal(timers.size, 0);
  controls(tree).props.onBlur({ currentTarget: { contains: () => true }, relatedTarget: {} }); tree = view.render(); assert.equal(timers.size, 0);
  controls(tree).props.onBlur({ currentTarget: { contains: () => false }, relatedTarget: null }); tree = view.render(); assert.equal(timers.size, 1);
  assert.equal(pause(tree), undefined);
  visibleQuote(tree).props.onNext(); tree = view.render(); assert.equal(visibleQuote(tree).props.model, 'H100');
  assert.equal(timers.size, 1);
});

test('백그라운드·비활성·모델 하나·정리 후에는 자동 순환을 실행하지 않는다', () => {
  const view = setup(); let tree = view.render(); document.hidden = true; tick(); tree = view.render(); assert.equal(visibleQuote(tree).props.model, 'B300');
  document.hidden = false; view.change({ active: false }); view.render(); assert.equal(timers.size, 0);
  view.change({ active: true, models: ['H100'] }); tree = view.render(); assert.equal(visibleQuote(tree).props.model, 'H100'); assert.equal(timers.size, 0); assert.equal(pause(tree), undefined);
  hooks.reset(); assert.equal(listeners.size, 0);
});

test('동작 줄이기 설정은 자동 순환을 끄며 수동 전환은 제공한다', () => {
  media.matches = true; const view = setup(); let tree = view.render(); assert.equal(timers.size, 0); assert.equal(pause(tree), undefined);
  visibleQuote(tree).props.onNext(); tree = view.render(); assert.equal(visibleQuote(tree).props.model, 'H100');
  media.matches = false; listeners.forEach(fn => fn()); view.render(); assert.equal(timers.size, 1);
});

test('각 모델의 실제 중앙값·이전 값과 현재 표시 통화로 독립 시세를 만든다', () => {
  fixture.setup({ B300: { status: 'success', data: { median: 11, previous: { median_price: 10 }, snapshot_date: '2026-12-09' } },
    H100: { status: 'success', data: { median: 4, previous: { median_price: 5 } } } });
  const view = setup(); let tree = view.render();
  const quotes = nodes(tree).filter(node => node.type?.name === 'ModelQuote').map(node => node.type(node.props));
  assert.match(text(quotes[0]), /B300\$11\.00\+10\.0%/); assert.match(text(quotes[1]), /H100\$4\.00−20\.0%/);
  assert.ok(fixture.calls.every(call => call.resource === 'summary' && call.query.currency === 'USD' && call.query.billing_type === 'on_demand' && call.query.region === 'all' && call.query.provider === 'all'));
  fixture.setup({ B300: { status: 'success', data: { median: 12000 } } }, 'KRW');
  const quote = visibleQuote(tree); assert.match(text(quote.type(quote.props)), /₩12,000.*—/); assert.equal(fixture.calls[0].query.currency, 'KRW');
});

test('없거나 실패한 시세를 다른 모델 가격이나 0%로 채우지 않고 실제 0원은 표시한다', () => {
  fixture.setup({ B300: { status: 'error', error: '연결 실패' }, H100: { status: 'success', data: { median: 0, previous: { median_price: 0 } } } });
  const tree = setup().render(); const quotes = nodes(tree).filter(node => node.type?.name === 'ModelQuote').map(node => node.type(node.props));
  assert.equal(text(quotes[0]), 'B300조회 실패—'); assert.equal(text(quotes[1]), 'H100$0.000.0%');
  assert.equal(text(quotes[2]), 'H200가격 미제공—');
});

test('시세 띠는 모든 모델을 동시에 표시하고 한 칸 순환 타이머를 켜지 않는다', () => {
  const tree = setup({ mode: 'strip' }).render();
  const quotes = nodes(tree).filter(node => node.type?.name === 'ModelQuote');
  assert.deepEqual(quotes.map(node => node.props.model), ['B300', 'H100', 'H200']);
  assert.ok(quotes.every(node => node.props.visible && node.props.strip));
  assert.equal(timers.size, 0);
  assert.equal(nodes(tree).some(node => node.props?.className === 'market-snapshot-fx'), false);
});

test('상단 환율 전용 표시는 GPU 시세를 중복 조회하거나 순환하지 않는다', () => {
  const tree = setup({ mode: 'fx' }).render();
  assert.equal(nodes(tree).some(node => node.type?.name === 'ModelQuote'), false);
  assert.equal(timers.size, 0);
  assert.ok(nodes(tree).some(node => node.props?.className === 'market-snapshot-fx'));
});

test('가격이 없다고 확인된 모델만 시세 순환에서 제외하고 실제 0원과 미확인은 유지한다', async () => {
  const { availableTickerModels } = await import('../src/hooks/useMarketTicker.js');
  const models = ['B300', 'VR200 NVL72', 'H100'];
  assert.deepEqual(availableTickerModels(models, 'USD', {'USD:B300': true, 'USD:VR200 NVL72': false}), ['B300', 'H100']);
  assert.deepEqual(availableTickerModels(models, 'KRW', {'USD:VR200 NVL72': false}), models);
  assert.deepEqual(availableTickerModels(['VR200 NVL72'], 'USD', {'USD:VR200 NVL72': false}), ['VR200 NVL72']);
});
