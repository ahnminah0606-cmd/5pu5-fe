import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { costReportFixture } from './fixtures/costReport.mjs';

const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/cost-report-ui-`);
after(() => rm(directory, { recursive: true, force: true }));
await writeFile(`${directory}/hooks.mjs`, `
let slots=[], index=0, pending=[], dirty=false;
export const reset=()=>{slots.forEach(s=>s?.cleanup?.());slots=[];index=0;pending=[];};
export const begin=()=>{index=0;dirty=false;};
export const flush=()=>{const jobs=pending;pending=[];jobs.forEach(fn=>fn());return dirty;};
export function useState(initial){const key=index++;if(!(key in slots))slots[key]=typeof initial==='function'?initial():initial;return [slots[key],v=>{const next=typeof v==='function'?v(slots[key]):v;if(!Object.is(next,slots[key])){slots[key]=next;dirty=true;}}];}
export function useRef(initial){const key=index++;return slots[key]??={current:initial};}
export function useId(){index++;return 'report-test';}
const same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
export function useEffect(fn,deps){const key=index++,old=slots[key];if(!same(old?.deps,deps)){old?.cleanup?.();const entry=slots[key]={deps};pending.push(()=>{entry.cleanup=fn();});}}
`);
await writeFile(`${directory}/fixtures.mjs`, `export let session;export const setSession=value=>session=value;
export const costApiEnabled=true;export default ()=>session;export const createPortal=node=>node;`);
await build({ entryPoints: ['src/components/CostReportWorkspace.jsx'], outfile: `${directory}/workspace.mjs`,
  bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, logLevel: 'silent',
  plugins: [{ name: 'report-ui-fixtures', setup(builder) {
    builder.onResolve({ filter: /^react$/ }, args => /\/(CostReportWorkspace\.jsx|useApiResource\.js)$/.test(args.importer) ? { path: `${directory}/hooks.mjs`, external: true } : undefined);
    builder.onResolve({ filter: /useCostSession\.js$/ }, () => ({ path: `${directory}/fixtures.mjs`, external: true }));
    builder.onResolve({ filter: /^react-dom$/ }, () => ({ path: `${directory}/fixtures.mjs`, external: true }));
  } }],
});
const hooks = await import(pathToFileURL(`${directory}/hooks.mjs`));
const fixture = await import(pathToFileURL(`${directory}/fixtures.mjs`));
const { default: Workspace } = await import(pathToFileURL(`${directory}/workspace.mjs`));
const previousWindow = globalThis.window, previousDocument = globalThis.document;
let prints = 0;
globalThis.window = { print: () => { prints++; } }; globalThis.document = { body: {} };
after(() => { globalThis.window = previousWindow; globalThis.document = previousDocument; });
afterEach(() => { hooks.reset(); prints = 0; });
const nodes = node => !node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
const text = node => node == null || typeof node === 'boolean' ? '' : typeof node === 'object' ? [node.props?.children].flat(Infinity).map(text).join('') : String(node);
const button = (tree, label) => nodes(tree).find(node => node.type === 'button' && text(node) === label);
const sheet = tree => nodes(tree).find(node => node.type?.name === 'CostReportSheet' && node.props.record);
const select = tree => nodes(tree).find(node => Array.isArray(node.props?.items) && typeof node.props?.onValueChange === 'function');
const printRoot = tree => nodes(tree).find(node => node.props?.className === 'cost-report-print-root');
function renderHook(Component, props) {
  for (let attempt = 0; attempt < 12; attempt++) { hooks.begin(); const tree = Component(props); if (!hooks.flush()) return tree; }
  throw new Error('렌더가 안정되지 않았어요.');
}
async function waitFor(read, accept) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const value = read(); if (accept(value)) return value;
    await new Promise(resolve => setTimeout(resolve, 2));
  }
  throw new Error('보고서 화면이 예상 상태가 되지 않았어요.');
}
function setup({ initialRecordId = null } = {}) {
  let records = [costReportFixture(41), costReportFixture(42)], pageError = null, detailError = null;
  const gates = new Map(), calls = [];
  const api = {
    list: async (page, signal) => { calls.push(['list', page]); if (pageError) throw pageError; return { items: records.slice(page * 20, (page + 1) * 20), has_next: records.length > (page + 1) * 20 }; },
    detail: async (id, signal) => { calls.push(['detail', String(id)]); if (gates.has(String(id))) await gates.get(String(id)).promise; if (detailError) throw detailError; return records.find(record => String(record.calculation_id) === String(id)) || costReportFixture(Number(id)); },
  };
  fixture.setSession({ status: 'signed-in', revision: 1, api });
  let key;
  const render = () => {
    const boundary = Workspace({ recordId: initialRecordId });
    if (key !== boundary.key) { hooks.reset(); key = boundary.key; }
    return typeof boundary.type === 'function' ? renderHook(boundary.type, boundary.props) : boundary;
  };
  const ready = (id = 41) => waitFor(render, tree => sheet(tree)?.props.record.calculation_id === id);
  return { api, calls, render, ready, setRecords: value => { records = value; },
    failList: value => { pageError = value; }, failDetail: value => { detailError = value; },
    defer: id => { let resolve; const promise = new Promise(done => { resolve = done; }); gates.set(String(id), { promise, resolve }); return resolve; },
  };
}

test('실제 목록·상세 조회 경로에서 첫 기록을 열고 선택 항목만 동일한 출력 문서에 전달한다', async () => {
  const view = setup(); let tree = await view.ready();
  assert.deepEqual(view.calls, [['list', 0], ['detail', '41']]);
  button(tree, '간단 요약').props.onClick(); tree = view.render();
  assert.deepEqual(sheet(tree).props.selected, ['checks']);
  assert.deepEqual(printRoot(tree).props.children.props.selected, ['checks']);
  button(tree, 'PDF 저장 / 인쇄').props.onClick(); assert.equal(prints, 1);
});

test('목록·상세 조회 실패 때 보고서를 만들지 않고 재시도를 제공한다', async () => {
  const view = setup(); view.failList(new Error('목록 연결 실패'));
  let tree = await waitFor(view.render, tree => text(tree).includes('목록 연결 실패'));
  assert.equal(button(tree, 'PDF 저장 / 인쇄').props.disabled, true); assert.equal(printRoot(tree), undefined);
  view.failList(null); view.failDetail(new Error('기록 삭제됨'));
  button(tree, '다시 시도').props.onClick();
  tree = await waitFor(view.render, tree => text(tree).includes('기록 삭제됨'));
  assert.equal(printRoot(tree), undefined); assert.equal(button(tree, 'PDF 저장 / 인쇄').props.disabled, true);
});

test('기록을 빠르게 바꿔도 이전의 늦은 응답이 새 미리보기·출력 문서를 덮어쓰지 않는다', async () => {
  const view = setup(); await view.ready();
  const release = view.defer(42);
  select(view.render()).props.onValueChange('42');
  let tree = view.render(); assert.equal(printRoot(tree), undefined); assert.equal(button(tree, 'PDF 저장 / 인쇄').props.disabled, true);
  await waitFor(view.render, () => view.calls.some(call => call[0] === 'detail' && call[1] === '42'));
  select(view.render()).props.onValueChange('41'); await view.ready();
  release(); await Promise.resolve(); tree = view.render();
  assert.equal(sheet(tree).props.record.calculation_id, 41);
  assert.equal(printRoot(tree).props.children.props.record.calculation_id, 41);
});

test('같은 API로 로그인 계정이 바뀌면 기록·쪽 번호·고객용 정보·이전 출력 문서를 새로 시작한다', async () => {
  const view = setup(); view.setRecords(Array.from({ length: 21 }, (_, i) => costReportFixture(41 + i)));
  let tree = await view.ready(); button(tree, '다음').props.onClick();
  await waitFor(view.render, () => view.calls.some(call => call[0] === 'list' && call[1] === 1));
  view.setRecords([costReportFixture(101)]);
  fixture.setSession({ status: 'signed-in', revision: 2, api: view.api });
  tree = view.render(); assert.equal(printRoot(tree), undefined);
  tree = await view.ready(101);
  assert.equal(view.calls.filter(call => call[0] === 'list').at(-1)[1], 0);
  assert.equal(printRoot(tree).props.children.props.record.calculation_id, 101);
  assert.equal(sheet(tree).props.audience, 'internal');
});

test('연결 시 전달한 기록 ID는 최근 기록으로 바꾸지 않고 해당 상세를 직접 조회한다', async () => {
  const view = setup({ initialRecordId: '89' }); await view.ready(89);
  assert.ok(view.calls.some(call => call[0] === 'detail' && call[1] === '89'));
  assert.ok(!view.calls.some(call => call[0] === 'detail' && call[1] === '41'));
});

test('고객용 정보는 다른 기록으로 가져가지 않고 고객 문서 분기를 출력에 사용한다', async () => {
  const view = setup(); let tree = await view.ready();
  const audience = nodes(tree).find(node => node.type === 'button' && text(node).includes('고객 제출용'));
  audience.props.onClick(); tree = view.render();
  const name = nodes(tree).find(node => node.type === 'label' && text(node) === '고객사');
  nodes(name).find(node => node.type === 'input').props.onChange({ target: { value: 'A 고객' } }); tree = view.render();
  assert.equal(printRoot(tree).props.children.props.audience, 'customer');
  assert.equal(printRoot(tree).props.children.props.customer.name, 'A 고객');
  select(tree).props.onValueChange('42'); tree = await view.ready(42);
  assert.equal(printRoot(tree).props.children.props.customer.name, '');
});
