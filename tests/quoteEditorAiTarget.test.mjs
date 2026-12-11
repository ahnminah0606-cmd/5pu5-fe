// 2026-12-11 | 견적 편집기의 AI 수정 대상 고르기(FE 리뷰): 사용자가 고른 품목만 AI에 알리고 고친다.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { emptyDraft, emptyLine } from '../src/utils/quoteModel.js';

await mkdir(`${process.cwd()}/node_modules/.cache`, { recursive: true });
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/quote-editor-`);
after(() => rm(directory, { recursive: true, force: true }));
await writeFile(`${directory}/hooks.mjs`, `
let slots=[], index=0, pending=[];
export const reset=()=>{slots=[];index=0;pending=[];};
export const begin=()=>{index=0;};
export const flush=()=>{const jobs=pending;pending=[];jobs.forEach(fn=>fn());};
export const useId=()=>'quote';
export function useState(initial){const key=index++;if(!(key in slots))slots[key]=typeof initial==='function'?initial():initial;return [slots[key],v=>{slots[key]=typeof v==='function'?v(slots[key]):v;}];}
export function useRef(initial){const key=index++;return slots[key]??=( {current:initial} );}
export function useEffect(fn,deps){const key=index++,old=slots[key];if(!old||deps.some((v,i)=>v!==old[i])){slots[key]=deps;pending.push(fn);}}
`);
await writeFile(`${directory}/mocks.mjs`, `
export const sources={};
export let records=[];
export const setRecords=items=>{records=items;};
export default function useApiResource(){return {status:'success',data:records,retry(){}};}
export function useWorkspaceSource(name,value){sources[name]=value;}
`);
await build({ entryPoints: ['src/components/quote/QuoteEditor.jsx'], outfile: `${directory}/component.mjs`, bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', logLevel: 'silent',
  plugins: [{ name: 'quote-editor-mocks', setup(builder) {
    builder.onResolve({ filter: /^react$/ }, args => args.importer.endsWith('/QuoteEditor.jsx') ? { path: `${directory}/hooks.mjs`, external: true } : undefined);
    builder.onResolve({ filter: /(useApiResource|useWorkspaceBridge)\.js$/ }, () => ({ path: `${directory}/mocks.mjs`, external: true }));
  } }] });
const { default: QuoteEditor } = await import(pathToFileURL(`${directory}/component.mjs`));
const hooks = await import(pathToFileURL(`${directory}/hooks.mjs`));
const mocks = await import(pathToFileURL(`${directory}/mocks.mjs`));

const nodes = node => !node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
const text = node => typeof node === 'string' || typeof node === 'number' ? String(node) : !node || typeof node !== 'object' ? '' : [node.props?.children].flat(Infinity).map(text).join('');
mocks.setRecords([
  { calculation_id: 12, label: '기록 A', gpu_model: 'H100', cost_per_gpu_hour_krw: 5500, recommended_price_krw: 7000, selected_price_krw: 7500 },
  { calculation_id: 13, label: '기록 B', gpu_model: 'B300', cost_per_gpu_hour_krw: 9000, recommended_price_krw: 12000, selected_price_krw: 12500 },
]);
const first = emptyLine({ calculationId: '12', gpuCount: '4', months: '12', unitPrice: '8000' });
const second = emptyLine({ calculationId: '13', gpuCount: '8', months: '6', unitPrice: '14000' });

function screen(lines) {
  hooks.reset();
  const props = { mode: 'create', api: {}, costApi: {}, initialDraft: emptyDraft({ lines }), draftKey: 'create-1', active: true };
  const render = () => { hooks.begin(); const tree = QuoteEditor(props); hooks.flush(); return tree; };
  let tree = render();
  return {
    rerender() { tree = render(); return tree; },
    lines: () => nodes(tree).filter(node => node.type?.name === 'LineEditor'),
    note: () => text(tree),
    source: () => mocks.sources.quote,
  };
}
const quoteLineOf = view => view.source().read({ page: 'quote' })?.quoteLine ?? null;

test('품목이 하나여도 선택하기 전에는 품목을 보내지 않는다', async () => {
  const view = screen([first]);
  assert.equal(quoteLineOf(view), null);
  assert.equal(typeof view.source().handlers.edit_quote_draft, 'function');
  await assert.rejects(view.source().handlers.edit_quote_draft({ draftId: 'create-1', lineNo: 1, unitPrice: { amount: 20000, currency: 'KRW' } }), /품목을 먼저 선택/);
  view.lines()[0].props.aiTarget.onSelect();
  view.rerender();
  assert.deepEqual(quoteLineOf(view), { draft_id: 'create-1', line_no: 1, model: 'H100', gpu_count: 4, contract_months: 12, unit_price_krw: 8000, unit_cost_krw: 5500 });
});

test('품목이 여럿이면 고르기 전에는 AI에 품목을 알리지 않고, 고른 품목의 단가만 바꾼다', async () => {
  const view = screen([first, second]);
  assert.deepEqual(view.lines().map(line => line.props.aiTarget?.selected), [false, false]);
  assert.match(view.note(), /오푸냥이에게 물어볼 품목을 골라 주세요/);
  assert.equal(quoteLineOf(view), null);
  assert.equal(typeof view.source().handlers.edit_quote_draft, 'function');

  view.lines()[1].props.aiTarget.onSelect();
  view.rerender();
  assert.deepEqual(view.lines().map(line => line.props.aiTarget.selected), [false, true]);
  assert.doesNotMatch(view.note(), /골라 주세요/);
  assert.equal(quoteLineOf(view).line_no, 2);
  assert.equal(quoteLineOf(view).model, 'B300');

  const row = view.lines()[1];
  const radio = nodes(row.type(row.props)).find(node => node.type === 'input' && node.props.type === 'radio');
  assert.equal(radio.props.checked, true);
  assert.equal(radio.props.name, view.lines()[0].props.aiTarget.name, '한 품목만 고를 수 있게 같은 이름을 쓴다');

  await view.source().handlers.edit_quote_draft({ draftId: 'create-1', lineNo: 2, unitPrice: { amount: 13000, currency: 'KRW' } });
  view.rerender();
  assert.deepEqual(view.lines().map(line => line.props.line.unitPrice), ['8000', '13000']);
});

test('고른 품목과 다른 품목, 지금과 다른 GPU 수가 오면 바꾸지 않는다', async () => {
  const view = screen([first, second]);
  view.lines()[0].props.aiTarget.onSelect();
  view.rerender();
  const { edit_quote_draft: edit } = view.source().handlers;
  await assert.rejects(edit({ draftId: 'other', lineNo: 1, unitPrice: { amount: 9000, currency: 'KRW' } }), /품목과 달라/);
  await assert.rejects(edit({ draftId: 'create-1', lineNo: 2, unitPrice: { amount: 9000, currency: 'KRW' } }), /품목과 달라/);
  await assert.rejects(edit({ draftId: 'create-1', lineNo: 1, gpuCount: 16, unitPrice: { amount: 9000, currency: 'KRW' } }), /단가만/);
  view.rerender();
  assert.deepEqual(view.lines().map(line => line.props.line.unitPrice), ['8000', '14000']);
});
