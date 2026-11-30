import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
await mkdir('node_modules/.cache', { recursive: true });
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/cost-records-`);
after(() => rm(directory, { recursive: true, force: true }));
// 작은 훅 실행기로 실제 컴포넌트의 클릭·비동기 응답·목록 재조회를 확인한다.
await writeFile(`${directory}/hooks.mjs`, `
let slots=[], index=0, pending=[];
export const reset=()=>{slots=[];index=0;pending=[];};
export const begin=()=>{index=0;};
export const flush=()=>{const jobs=pending;pending=[];jobs.forEach(fn=>fn());};
export function useState(initial){const key=index++;if(!(key in slots))slots[key]=initial;return [slots[key],v=>{slots[key]=typeof v==='function'?v(slots[key]):v;}];}
export function useRef(initial){const key=index++;return slots[key]??=( {current:initial} );}
export function useEffect(fn,deps){const key=index++,old=slots[key];if(!old||deps.some((v,i)=>v!==old[i])){slots[key]=deps;pending.push(fn);}}
`);
await build({ entryPoints: ['src/components/CostRecords.jsx'], outfile: `${directory}/component.mjs`, bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', logLevel: 'silent',
  plugins: [{ name: 'component-hooks', setup(builder) { builder.onResolve({ filter: /^react$/ }, args => args.importer.endsWith('/CostRecords.jsx') ? { path: `${directory}/hooks.mjs`, external: true } : undefined); } }] });
const { default: CostRecords } = await import(pathToFileURL(`${directory}/component.mjs`));
const hooks = await import(pathToFileURL(`${directory}/hooks.mjs`));
const settle = () => new Promise(resolve => setImmediate(resolve));
function nodes(node) { return !node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)]; }
const text = node => typeof node === 'string' || typeof node === 'number' ? String(node) : !node || typeof node !== 'object' ? '' : [node.props?.children].flat(Infinity).map(text).join('');
const record = { calculation_id: 1, label: '기록 A', gpu_model: 'B300', cost_per_gpu_hour_krw: 10, created_at: '2026-11-27T00:00:00Z' };
for (const action of ['detail', 'remove']) test(`${action} 404는 삭제 안내와 함께 오래된 상세·목록을 정리`, async () => {
  hooks.reset(); let listCalls = 0;
  const api = { list: async () => ({ items: ++listCalls === 1 ? [record] : [], has_next: false }),
    [action]: async () => { throw Object.assign(new Error('요청한 데이터를 찾을 수 없습니다.'), { status: 404 }); } };
  const render = () => { hooks.begin(); const tree = CostRecords({ api, revision: 0 }); hooks.flush(); return tree; };
  render(); await settle(); let tree = render();
  if (action === 'detail') await nodes(tree).find(n => n.type === 'button' && text(n).includes('기록 A')).props.onClick();
  else {
    nodes(tree).find(n => n.props?.['aria-label'] === '기록 A 삭제').props.onClick(); tree = render();
    await nodes(tree).find(n => n.type === 'button' && text(n) === '삭제 확인').props.onClick();
  }
  tree = render(); assert.ok(text(tree).includes('이미 삭제된 기록이에요.'));
  await settle(); tree = render();
  assert.equal(listCalls, 2); assert.ok(text(tree).includes('저장한 기록이 없어요.'));
  assert.equal(nodes(tree).some(n => n.props?.['aria-label'] === '원가 기록 상세'), false);
});
test('404 외 상세 오류는 목록을 지우거나 재조회하지 않는다', async () => {
  hooks.reset(); let calls = 0;
  const api = { list: async () => { calls++; return { items: [record], has_next: false }; }, detail: async () => { throw Object.assign(new Error('서버 오류'), { status: 500 }); } };
  const render = () => { hooks.begin(); const tree = CostRecords({ api, revision: 0 }); hooks.flush(); return tree; };
  render(); await settle(); let tree = render();
  await nodes(tree).find(n => n.type === 'button' && text(n).includes('기록 A')).props.onClick(); tree = render();
  assert.ok(text(tree).includes('서버 오류')); assert.ok(text(tree).includes('기록 A')); assert.equal(calls, 1);
});
