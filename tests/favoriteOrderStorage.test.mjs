import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { favoriteOfferingKey as key } from '../src/utils/favoriteOfferings.js';
import { favoriteOrderStorageKey } from '../src/utils/favoriteOrder.js';
await mkdir('node_modules/.cache', { recursive: true });
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/favorite-order-`);
after(() => rm(directory, { recursive: true, force: true }));
await writeFile(`${directory}/hooks.mjs`, `
let slots=[],index=0,pending=[];
export const reset=()=>{slots=[];index=0;pending=[];};
export const begin=()=>{index=0;};
export const flush=()=>{const jobs=pending;pending=[];jobs.forEach(fn=>fn());};
export function useState(initial){const k=index++;if(!(k in slots))slots[k]=typeof initial==='function'?initial():initial;return [slots[k],v=>{slots[k]=typeof v==='function'?v(slots[k]):v;}];}
export function useEffect(fn,deps){const k=index++,old=slots[k];if(!old||deps.some((v,i)=>v!==old[i])){slots[k]=deps;pending.push(fn);}}
`);
await build({ entryPoints: ['src/hooks/useFavoriteOrder.js'], outfile: `${directory}/order.mjs`, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent',
  plugins: [{ name: 'test-hooks', setup(builder) { builder.onResolve({ filter: /^react$/ }, () => ({ path: `${directory}/hooks.mjs`, external: true })); } }] });
const { default: useOrder } = await import(pathToFileURL(`${directory}/order.mjs`));
const hooks = await import(pathToFileURL(`${directory}/hooks.mjs`));
const a = { model: 'B300', id: 'a' }, b = { model: 'B300', id: 'b' }, c = { model: 'H100', id: 'c' };
function setup() {
  hooks.reset(); const stored = new Map(); let fail = false;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.localStorage = { getItem: k => stored.get(k) ?? null, setItem: (k, v) => { if (fail) throw new Error('blocked'); stored.set(k, v); } };
  const render = (items = [a, b, c], scope = 'account:1', ready = true) => { hooks.begin(); const value = useOrder(items, scope, ready); hooks.flush(); return value; };
  return { stored, render, block: () => { fail = true; } };
}
test('순서 저장·다시 열기·계정 전환은 분리되며 상품 데이터는 저장하지 않는다', () => {
  const { render, stored } = setup();
  render().move(key(b), key(a), [key(a), key(b), key(c)]);
  assert.deepEqual(render().ordered, [b, a, c]);
  assert.deepEqual(JSON.parse(stored.get(favoriteOrderStorageKey('account:1'))), [key(b), key(a), key(c)]);
  hooks.reset(); assert.deepEqual(render().ordered, [b, a, c]);
  render([a, b, c], 'account:2'); assert.deepEqual(render([a, b, c], 'account:2').ordered, [a, b, c]);
  render([a, b, c], 'account:1'); assert.deepEqual(render().ordered, [b, a, c]);
});
test('조회 중 빈 목록으로 저장 순서를 지우지 않고 확정 해제한 항목만 정리', () => {
  const { render, stored } = setup();
  render().move(key(b), key(a), [key(a), key(b), key(c)]);
  render([], 'account:1', false);
  assert.deepEqual(JSON.parse(stored.get(favoriteOrderStorageKey('account:1'))), [key(b), key(a), key(c)]);
  render([a, c]); render([a, c]);
  assert.deepEqual(JSON.parse(stored.get(favoriteOrderStorageKey('account:1'))), [key(a), key(c)]);
  assert.deepEqual(render([a, b, c]).ordered, [b, a, c]);
});
test('저장이 막혀도 현재 목록 이동은 유지하고 오류를 알리며 동기화 중 이동은 무시', () => {
  const { render, block } = setup(); block();
  render().move(key(b), key(a), [key(a), key(b), key(c)]);
  assert.equal(render().orderSaveError, true); assert.deepEqual(render().ordered, [b, a, c]);
  assert.equal(render([a, b, c], 'account:1', false).move(key(a), key(b), [key(a), key(b), key(c)]), false);
  assert.deepEqual(render().ordered, [b, a, c]);
});
