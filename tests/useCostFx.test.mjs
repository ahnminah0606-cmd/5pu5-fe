import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
await mkdir('node_modules/.cache',{recursive:true});
const dir=await mkdtemp(`${process.cwd()}/node_modules/.cache/cost-fx-`);
after(()=>rm(dir,{recursive:true,force:true}));
await writeFile(`${dir}/hooks.mjs`,`let slots=[],index=0,pending=[];
export const reset=()=>{for(const slot of slots)slot?.cleanup?.();slots=[];index=0;pending=[];};
export const begin=()=>{index=0;};
export const flush=()=>{for(const slot of pending.splice(0)){slot.cleanup?.();slot.cleanup=slot.fn();}};
export const replay=()=>{for(const slot of slots)if(slot?.fn){slot.cleanup?.();slot.cleanup=slot.fn();}};
export function useState(initial){const key=index++;if(!(key in slots))slots[key]=typeof initial==='function'?initial():initial;return [slots[key],v=>{slots[key]=typeof v==='function'?v(slots[key]):v;}];}
export function useRef(initial){const key=index++;return slots[key]??={current:initial};}
export function useEffect(fn,deps){const key=index++,old=slots[key];if(!old||deps.some((v,i)=>v!==old.deps[i])){const slot={deps,fn,cleanup:old?.cleanup};slots[key]=slot;pending.push(slot);}}
`);
await writeFile(`${dir}/api.mjs`,`export let calls=0;let resolve,reject,promise;export const reset=()=>{calls=0;promise=new Promise((a,b)=>{resolve=a;reject=b;});};export const ok=data=>resolve(data);export const fail=()=>reject(new Error('offline'));export const fetchUsdKrw=()=>{calls++;return promise;};`);
await writeFile(`${dir}/settings.mjs`,`export const getPublicSettings=()=>({costApiEnabled:true,costApiBaseUrl:'/api/v1'});`);
await build({entryPoints:['src/hooks/useCostFx.js'],outfile:`${dir}/hook.mjs`,bundle:true,format:'esm',platform:'node',packages:'external',logLevel:'silent',plugins:[{name:'hook-inputs',setup(b){b.onResolve({filter:/^react$/},()=>({path:`${dir}/hooks.mjs`,external:true}));b.onResolve({filter:/fxApi\.js$/},()=>({path:`${dir}/api.mjs`,external:true}));b.onResolve({filter:/publicSettings\.js$/},()=>({path:`${dir}/settings.mjs`,external:true}));}}]});
const hooks=await import(pathToFileURL(`${dir}/hooks.mjs`)),api=await import(pathToFileURL(`${dir}/api.mjs`)),{default:useFx}=await import(pathToFileURL(`${dir}/hook.mjs`));
const render=active=>{hooks.begin();const state=useFx(active);hooks.flush();return state;};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('원가 탭을 처음 열 때만 요청하고 StrictMode·탭 왕복은 같은 요청을 재사용한다',async()=>{
 hooks.reset();api.reset();render(false);assert.equal(api.calls,0);render(true);hooks.replay();assert.equal(api.calls,1);api.ok({fx_krw_per_usd:1452.3});await settle();assert.equal(render(true).status,'success');render(false);render(true);await settle();assert.equal(api.calls,1);
});
test('닫힌 탭의 늦은 응답은 반영하지 않고 다시 열면 같은 응답을 읽는다',async()=>{
 hooks.reset();api.reset();render(true);render(false);api.ok({fx_krw_per_usd:1440});await settle();assert.equal(render(false).data,null);render(true);await settle();assert.equal(render(true).data.fx_krw_per_usd,1440);assert.equal(api.calls,1);
});
test('실패는 데이터 없이 끝나고 명시적 재시도는 새 요청을 만든다',async()=>{
 hooks.reset();api.reset();render(true);api.fail();await settle();const failed=render(true);assert.equal(failed.status,'error');assert.equal(failed.data,null);assert.equal(api.calls,1);failed.retry();render(true);await settle();assert.equal(api.calls,2);
});
