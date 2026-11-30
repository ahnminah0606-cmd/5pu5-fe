import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
await mkdir('node_modules/.cache', { recursive: true });
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/product-picker-`);
after(() => rm(directory, { recursive: true, force: true }));
await build({ stdin: { contents: `import {createElement} from 'react'; import {renderToStaticMarkup} from 'react-dom/server';
import Group from './src/components/ProviderComparisonGroup.jsx';
export const render = props => renderToStaticMarkup(createElement(Group,props));`, resolveDir:process.cwd() }, outfile:`${directory}/render.mjs`,bundle:true,packages:'external',format:'esm',platform:'node',jsx:'automatic',logLevel:'silent' });
const {render} = await import(pathToFileURL(`${directory}/render.mjs`));
const props = {provider:{id:'bentaus',name:'Bentaus',configurations:[{id:'a',billing_type:'on_demand',normalized_price_usd_per_gpu_hour:5}]},model:'B300',billingType:'all',selectedKeys:new Set(),onToggleGroup:()=>{},favoriteOfferings:{isFavorite:()=>false}};
test('상품 고르기에서는 한 사업자의 모든 상품을 담는 일괄 체크를 제공하지 않는다',()=>{
 const html=render({...props,onToggleProduct:()=>{}});
 assert.doesNotMatch(html,/중앙값 가격 추이 비교/);
 assert.match(html,/Bentaus/);
 assert.match(html,/1개 상품/);
});
test('기존 가격 화면의 사업자 추이 체크는 그대로 유지한다',()=>{
 const html=render(props);
 assert.match(html,/Bentaus 중앙값 가격 추이 비교/);
});
