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
import Card from './src/components/FavoriteProductCard.jsx';
import Selector from './src/components/ProviderProductSelector.jsx';
export const selector = props => renderToStaticMarkup(createElement(Selector,props));
export const render = props => renderToStaticMarkup(createElement(Group,props));
export const card = props => renderToStaticMarkup(createElement(Card,props));`, resolveDir:process.cwd() }, outfile:`${directory}/render.mjs`,bundle:true,packages:'external',format:'esm',platform:'node',jsx:'automatic',logLevel:'silent' });
const {render,card,selector} = await import(pathToFileURL(`${directory}/render.mjs`));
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

const item={id:'a',model:'B300',providerId:'bentaus',providerName:'Bentaus',name:null,gpu_count:1,memory_gb_per_gpu:288,billing_type:'on_demand',contract_months:null};
test('공통 상품 양식은 비교·즐겨찾기·상세를 각각 독립 버튼으로 제공하고 체크박스를 만들지 않는다',()=>{
 const html=card({item,data:{...item,normalized_price_usd_per_gpu_hour:6.5,availability:'in_stock'},selected:true,favorite:false,onToggle:()=>{},onFavorite:()=>{},onOpen:()=>{}});
 assert.doesNotMatch(html,/role="checkbox"|type="checkbox"/);
 assert.match(html,/aria-pressed="true"/);
 assert.match(html,/비교 선택/);
 assert.match(html,/즐겨찾기 추가/);
 assert.match(html,/상품 상세 바로가기/);
 assert.equal((html.match(/<button /g)||[]).length,3);
 assert.match(html,/\$6.50/);
 assert.match(html,/재고 있음/);
});
test('같은 공통 양식에서 조회 중·실패·견적 문의를 숫자로 대체하지 않는다',()=>{
 const base={item,onToggle:()=>{},onFavorite:()=>{},onOpen:()=>{}};
 assert.match(card({...base,loading:true}),/확인 중/);
 assert.match(card({...base,loading:false}),/가격 확인 불가/);
 assert.match(card({...base,data:{...item,normalized_price_usd_per_gpu_hour:null}}),/견적 문의/);
});

test('상품 고르기는 화살표 대신 상품명으로 상세를 열고 비교·별 버튼을 유지한다',()=>{
 const html=card({item,picker:true,onToggle:()=>{},onFavorite:()=>{},onOpen:()=>{}});
 assert.doesNotMatch(html,/class="favorite-product-shortcut"/);
 assert.match(html,/class="picker-product-name"[^>]*상품 상세 바로가기/);
 assert.equal((html.match(/<button /g)||[]).length,3);
});

test('사업자 조건 선택은 실제 상품의 메모리·GPU·계약과 가격을 표시한다',()=>{
 const html=selector({provider:props.provider,model:'B300',rows:[{...item,id:'actual',memory_gb_per_gpu:288,gpu_count:8,normalized_price_usd_per_gpu_hour:3.61,billing_type:'reserved',contract_months:36}],favoriteOfferings:{isFavorite:()=>false},selectedKeys:new Set()});
 assert.match(html,/288GB/);assert.match(html,/8장/);assert.match(html,/Reserved · 3년/);assert.match(html,/\$3.61/);assert.match(html,/즐겨찾기 추가/);assert.match(html,/비교에 담기/);assert.doesNotMatch(html,/favorite-product-card/);
});
test('조회된 상품이 없으면 임의 조합·가격이나 저장 버튼을 만들지 않는다',()=>{
 const html=selector({provider:props.provider,rows:[]});
 assert.match(html,/선택한 조건에 맞는 상품이 없어요/);assert.doesNotMatch(html,/<select|<button|\$/);
});
