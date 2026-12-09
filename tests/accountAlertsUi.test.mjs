import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/account-alert-ui-`);
after(() => rm(directory, { recursive: true, force: true }));
// 기존 CostRecords 테스트와 같은 작은 훅 실행기. 계정 경계의 key가 바뀔 때 React처럼 폼을 정리한다.
await writeFile(`${directory}/hooks.mjs`, `
let slots=[], index=0, pending=[], dirty=false;
export const reset=()=>{slots.forEach(s=>s?.cleanup?.());slots=[];index=0;pending=[];};
export const begin=()=>{index=0;dirty=false;};
export const flush=()=>{const jobs=pending;pending=[];jobs.forEach(fn=>fn());return dirty;};
export function useState(initial){const key=index++;if(!(key in slots))slots[key]=typeof initial==='function'?initial():initial;return [slots[key],v=>{const next=typeof v==='function'?v(slots[key]):v;if(!Object.is(next,slots[key])){slots[key]=next;dirty=true;}}];}
export function useRef(initial){const key=index++;return slots[key]??={current:initial};}
export function useId(){index++;return 'test-id';}
const same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
export function useMemo(fn,deps){const key=index++;if(!same(slots[key]?.deps,deps))slots[key]={deps,value:fn()};return slots[key].value;}
export function useEffect(fn,deps){const key=index++,old=slots[key];if(!same(old?.deps,deps)){old?.cleanup?.();const entry=slots[key]={deps};pending.push(()=>{entry.cleanup=fn();});}}
`);
await writeFile(`${directory}/fixtures.mjs`, `
export let session,alerts,invoice;
export const setSession=value=>{session=value;};
export const setAlerts=value=>{alerts=value;};
export const setInvoice=value=>{invoice=value;};
export const costApiEnabled=true;
export const useCostSession=()=>session;
export const useCostFx=()=>({status:'idle'});
export const useWorkspaceSource=()=>{};
export const useNewsFeed=()=>({articles:[],readIds:new Set(),dismissArrival:()=>{}});
export const useNewsAlerts=()=>alerts;
export class CostInvoiceError extends Error {}
export const readCostInvoice=()=>invoice;
export const createPortal=node=>node;
`);
const mocks = new Map([
  ['../hooks/useCostSession.js', 'useCostSession'], ['../hooks/useCostFx.js', 'useCostFx'],
  ['../hooks/useNewsAlerts.js', 'useNewsAlerts'],
]);
for (const name of ['CostCalculatorWorkspace', 'NewsBell', 'PortalSearch']) await build({
  entryPoints: [`src/components/${name}.jsx`], outfile: `${directory}/${name}.mjs`, bundle: true,
  format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, logLevel: 'silent',
  plugins: [{ name: 'ui-fixtures', setup(builder) {
    builder.onResolve({ filter: /.*/ }, args => {
      if (args.path === `${directory}/fixtures.mjs`) return { path: args.path, external: true };
      if (!args.importer.endsWith(`/${name}.jsx`)) return;
      if (args.path === 'react') return { path: `${directory}/hooks.mjs`, external: true };
      if (mocks.has(args.path) || ['react-dom', '../hooks/useWorkspaceBridge.js', '../hooks/useNewsFeed.jsx', '../services/readCostInvoice.js'].includes(args.path))
        return { path: args.path, namespace: 'ui-fixture' };
    });
    builder.onLoad({ filter: /.*/, namespace: 'ui-fixture' }, args => ({ contents: mocks.has(args.path)
      ? `export {${mocks.get(args.path)} as default,costApiEnabled} from '${directory}/fixtures.mjs';`
      : `export * from '${directory}/fixtures.mjs';`, loader: 'js' }));
  } }],
});
const hooks = await import(pathToFileURL(`${directory}/hooks.mjs`));
const fixture = await import(pathToFileURL(`${directory}/fixtures.mjs`));
const { default: CostWorkspace } = await import(pathToFileURL(`${directory}/CostCalculatorWorkspace.mjs`));
const { default: NewsBell } = await import(pathToFileURL(`${directory}/NewsBell.mjs`));
const { default: PortalSearch } = await import(pathToFileURL(`${directory}/PortalSearch.mjs`));
const previousWindow = globalThis.window, previousDocument = globalThis.document;
globalThis.window = { innerWidth: 1920, addEventListener() {}, removeEventListener() {} };
globalThis.document = { body: {}, addEventListener() {}, removeEventListener() {} };
after(() => { hooks.reset(); globalThis.window = previousWindow; globalThis.document = previousDocument; });
const nodes = node => !node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
const field = (tree, label) => nodes(tree).find(node => node.props?.label === label);
function renderHook(component, props) {
  for (let attempt = 0; attempt < 10; attempt++) {
    hooks.begin(); const tree = component(props);
    if (!hooks.flush()) return tree;
  }
  throw new Error('렌더가 안정되지 않았어요.');
}
function costRenderer() {
  let key;
  return (props = {}) => {
    const boundary = CostWorkspace({ models: ['B300'], defaultModel: 'B300', ...props });
    if (boundary.key !== key) { hooks.reset(); key = boundary.key; }
    return renderHook(boundary.type, boundary.props);
  };
}
const session = revision => ({ revision, status: 'signed-in', api: { patch: async () => {} } });

test('계정이 바뀌면 원가 입력을 비우고, 같은 계정의 화면 이동·토큰 갱신에서는 유지한다', () => {
  hooks.reset(); fixture.setSession(session(1)); const render = costRenderer();
  let tree = render(); field(tree, '상면·전력·냉각').props.onChange('123456789');
  tree = render({ active: false }); assert.equal(field(tree, '상면·전력·냉각').props.value, '123456789');
  fixture.setSession({ ...session(1), accessToken: 'renewed' });
  tree = render(); assert.equal(field(tree, '상면·전력·냉각').props.value, '123456789');
  fixture.setSession({ ...session(2), status: 'signed-out' });
  tree = render(); assert.equal(field(tree, '상면·전력·냉각').props.value, '');
  fixture.setSession(session(3));
  tree = render(); assert.equal(field(tree, '상면·전력·냉각').props.value, '');
});

test('계정 전환 전에 읽던 청구서는 늦게 끝나도 새 폼에 반영하지 않는다', async () => {
  hooks.reset(); fixture.setSession(session(1)); const render = costRenderer();
  let complete; fixture.setInvoice(new Promise(resolve => { complete = resolve; }));
  const tree = render();
  const read = nodes(tree).find(node => node.type === 'input' && node.props.type === 'file').props.onChange({ target: { files: [{ name: 'A계정.xlsx' }], value: '' } });
  fixture.setSession(session(2)); render();
  complete({ values: { facility: 999999 }, bill: { file_name: 'A계정.xlsx' }, warnings: [] });
  await read;
  assert.equal(field(render(), '상면·전력·냉각').props.value, '');
});

test('보고서 바로가기는 홈 원가계산 아이콘 뒤에 있고, 원가 사이드바는 기존 세 탭을 유지한다', () => {
  hooks.reset(); fixture.setSession(session(1));
  const tree = costRenderer()({ resultsOpen: true });
  const tabs = nodes(tree).find(node => node.props?.className === 'cost-panel-tabs');
  assert.deepEqual(nodes(tabs).filter(node => node.type === 'button').map(node => node.props.children), ['계산 결과', '추이', '저장 기록']);
  hooks.reset(); let opens = 0;
  const portal = renderHook(PortalSearch, { models: ['B300'], onReport: () => { opens++; } });
  const shortcuts = nodes(portal).find(node => node.props?.className === 'portal-shortcut-row');
  const entries = nodes(shortcuts).filter(node => ['a', 'button'].includes(node.type));
  assert.deepEqual(entries.map(node => node.props['aria-label']), ['가격 대시보드 바로가기', 'GPU 뉴스 바로가기', '원가계산 바로가기', '원가 분석 보고서 바로가기']);
  entries.at(-1).props.onClick();
  assert.equal(opens, 1);
});

test('알림 배지가 바뀌어도 더보기 목록을 재조회하지 않고, 계정이 바뀌면 새 목록을 읽는다', () => {
  hooks.reset(); let calls = 0;
  const alerts = { access: 'ready', accountKey: 'account:1', settings: {}, unreadCount: 40, notifications: [], markingIds: [],
    loadNotifications: () => { calls++; } };
  fixture.setAlerts(alerts);
  let tree = renderHook(NewsBell);
  nodes(tree).find(node => node.props?.className === 'news-bell-button').props.onClick();
  renderHook(NewsBell); assert.equal(calls, 1);
  fixture.setAlerts({ ...alerts, unreadCount: 39 });
  renderHook(NewsBell); assert.equal(calls, 1, '기사 읽음·배지 갱신은 펼친 목록을 유지한다');
  fixture.setAlerts({ ...alerts, accountKey: 'account:2' });
  renderHook(NewsBell); assert.equal(calls, 2, '다른 계정으로 바뀌면 그 계정의 목록을 읽는다');
});
