import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/news-pagination-`);
after(() => rm(directory, { recursive: true, force: true }));
await writeFile(`${directory}/hooks.mjs`, `
let slots=[],index=0,pending=[],dirty=false;
export const reset=()=>{slots.forEach(s=>s?.cleanup?.());slots=[];index=0;pending=[];};
export const begin=()=>{index=0;dirty=false;};
export const flush=()=>{const jobs=pending;pending=[];jobs.forEach(fn=>fn());return dirty;};
export function useState(initial){const key=index++;if(!(key in slots))slots[key]=typeof initial==='function'?initial():initial;return [slots[key],v=>{const next=typeof v==='function'?v(slots[key]):v;if(!Object.is(next,slots[key])){slots[key]=next;dirty=true;}}];}
export function useRef(initial){const key=index++;return slots[key]??={current:initial};}
const same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
export function useEffect(fn,deps){const key=index++,old=slots[key];if(!same(old?.deps,deps)){old?.cleanup?.();const entry=slots[key]={deps};pending.push(()=>{entry.cleanup=fn();});}}
`);
await writeFile(`${directory}/fixtures.mjs`, `let load;export const setLoad=fn=>{load=fn};export const getNewsPage=args=>load(args);export const useNewsFeed=()=>({markRead:()=>{}});`);
await build({ entryPoints: ['src/components/NewsWorkspace.jsx'], outfile: `${directory}/workspace.mjs`, bundle: true,
  format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, logLevel: 'silent',
  plugins: [{ name: 'news-ui-fixtures', setup(builder) {
    builder.onResolve({ filter: /^react$/ }, args => /\/(NewsWorkspace\.jsx|useNewsPages\.js)$/.test(args.importer) ? { path: `${directory}/hooks.mjs`, external: true } : undefined);
    builder.onResolve({ filter: /(?:newsApi\.js|useNewsFeed\.jsx)$/ }, () => ({ path: `${directory}/fixtures.mjs`, external: true }));
  } }],
});
const hooks = await import(pathToFileURL(`${directory}/hooks.mjs`));
const fixture = await import(pathToFileURL(`${directory}/fixtures.mjs`));
const { default: Workspace } = await import(pathToFileURL(`${directory}/workspace.mjs`));
afterEach(() => hooks.reset());
const nodes = node => !node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
const text = node => node == null || typeof node === 'boolean' ? '' : typeof node === 'object' ? [node.props?.children].flat(Infinity).map(text).join('') : String(node);
const button = (tree, name) => nodes(tree).find(node => node.type === 'button' && text(node) === name);
const articles = tree => nodes(tree).filter(node => node.type?.name === 'Article').map(node => node.props.article.id);
const article = (id, model = 'A100') => ({ id: String(id), title: `${model} 소식 ${id}`, source: 'Example', url: `https://example.com/${id}`, date: null, seenDate: '2026-12-10', models: [model], model, image: null });
const page = (ids, nextBeforeId = null, model = 'A100') => ({ articles: ids.map(id => article(id, model)), nextBeforeId });
const gate = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function setup(load, initialModel = 'all') {
  const calls = [];
  fixture.setLoad(async args => { calls.push(args); return load(args, calls.length); });
  const render = () => {
    for (let attempt = 0; attempt < 12; attempt++) { hooks.begin(); const tree = Workspace({ initialModel }); if (!hooks.flush()) return tree; }
    throw new Error('뉴스 화면이 안정되지 않았어요.');
  };
  return { calls, render };
}
async function waitFor(read, accept) {
  for (let attempt = 0; attempt < 100; attempt++) { const value = read(); if (accept(value)) return value; await new Promise(resolve => setTimeout(resolve, 2)); }
  throw new Error('뉴스 화면이 예상 상태가 되지 않았어요.');
}

test('첫 페이지에 기사가 없어도 모델 탭을 유지하며 A100은 별도로 첫 페이지를 조회한다', async () => {
  const view = setup(({ model }) => model === 'A100' ? page([5, 4, 3, 2, 1]) : page([]));
  let tree = await waitFor(view.render, tree => text(tree).includes('등록된 기사가 아직 없어요.'));
  assert.ok(button(tree, 'A100')); assert.ok(button(tree, 'B200'));
  button(tree, 'A100').props.onClick(); tree = await waitFor(view.render, tree => articles(tree).length === 5);
  assert.deepEqual(view.calls.map(({ model, beforeId }) => [model, beforeId]), [['all', undefined], ['A100', undefined]]);
  assert.ok(button(tree, 'B200')); assert.equal(button(tree, '더 보기'), undefined);
});

test('더보기를 연속 눌러도 같은 커서를 한 번만 조회하고 중복 기사 없이 이어 붙인다', async () => {
  const next = gate();
  const view = setup((args, count) => count === 1 ? page([120, 119], 119) : next.promise, 'A100');
  let tree = await waitFor(view.render, tree => articles(tree).length === 2);
  const more = button(tree, '더 보기'); more.props.onClick(); more.props.onClick(); tree = view.render();
  assert.equal(view.calls.length, 2); assert.equal(view.calls[1].model, 'A100'); assert.equal(view.calls[1].beforeId, 119);
  assert.equal(button(tree, '불러오는 중…').props.disabled, true);
  next.resolve(page([119, 118])); tree = await waitFor(view.render, tree => articles(tree).length === 3);
  assert.deepEqual(articles(tree), ['120', '119', '118']); assert.equal(button(tree, '더 보기'), undefined);
});

test('더보기 중 탭을 바꾸면 요청을 취소하고 늦은 응답을 버리며 복귀 시 첫 페이지로 시작한다', async () => {
  const next = gate();
  const view = setup(({ model, beforeId }) => beforeId ? next.promise : page([model === 'A100' ? 120 : 200], 100, model), 'A100');
  let tree = await waitFor(view.render, tree => articles(tree).includes('120'));
  button(tree, '더 보기').props.onClick(); button(tree, 'B200').props.onClick(); tree = view.render();
  assert.deepEqual(articles(tree), []); assert.equal(view.calls[1].signal.aborted, true);
  tree = await waitFor(view.render, tree => articles(tree).includes('200'));
  next.resolve(page([99])); await Promise.resolve(); tree = view.render(); assert.deepEqual(articles(tree), ['200']);
  button(tree, 'A100').props.onClick(); tree = await waitFor(view.render, tree => articles(tree).includes('120'));
  assert.deepEqual(view.calls.map(({ model, beforeId }) => [model, beforeId]), [['A100', undefined], ['A100', 100], ['B200', undefined], ['A100', undefined]]);
});

test('추가 조회 실패는 기존 목록을 유지하고 재시도에 같은 커서를 사용한다', async () => {
  const view = setup((args, count) => count === 1 ? page([120], 100) : count === 2 ? Promise.reject(new Error('연결 실패')) : page([99]), 'A100');
  let tree = await waitFor(view.render, tree => articles(tree).length === 1); button(tree, '더 보기').props.onClick();
  tree = await waitFor(view.render, tree => !!button(tree, '다시 불러오기')); assert.deepEqual(articles(tree), ['120']);
  button(tree, '다시 불러오기').props.onClick(); tree = await waitFor(view.render, tree => articles(tree).length === 2);
  assert.equal(view.calls[1].beforeId, 100); assert.equal(view.calls[2].beforeId, 100);
  assert.equal(button(tree, '더 보기'), undefined);
});

test('첫 조회 실패는 오류와 재시도를 보이고 전체 탭 전환은 이전 커서를 가져가지 않는다', async () => {
  const view = setup((args, count) => count === 1 ? Promise.reject(new Error('연결 실패')) : page([120], 100), 'A100');
  let tree = await waitFor(view.render, tree => !!button(tree, '다시 시도'));
  assert.deepEqual(articles(tree), []); button(tree, '다시 시도').props.onClick();
  tree = await waitFor(view.render, tree => articles(tree).length === 1); button(tree, '전체').props.onClick();
  tree = view.render(); await waitFor(view.render, tree => articles(tree).length === 1);
  assert.equal(view.calls.at(-1).model, 'all'); assert.equal(view.calls.at(-1).beforeId, undefined);
});

test('유효 기사 없는 페이지여도 서버가 다음 커서를 주면 더보기를 유지한다', async () => {
  const view = setup((args, count) => count === 1 ? page([], 100) : page([99]), 'A100');
  let tree = await waitFor(view.render, tree => !!button(tree, '더 보기'));
  button(tree, '더 보기').props.onClick(); tree = await waitFor(view.render, tree => articles(tree).length === 1);
  assert.deepEqual(articles(tree), ['99']); assert.equal(button(tree, '더 보기'), undefined);
});
