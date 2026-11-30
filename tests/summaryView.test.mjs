import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
await mkdir('node_modules/.cache', { recursive: true });
const directory=await mkdtemp(`${process.cwd()}/node_modules/.cache/summary-view-`);
after(()=>rm(directory,{recursive:true,force:true}));
await build({stdin:{contents:`import {createElement} from 'react'; import {renderToStaticMarkup} from 'react-dom/server';
import PriceSummary from './src/components/PriceSummary.jsx';
import SummaryPriceChange from './src/components/SummaryPriceChange.jsx';
export const renderChange=(change,preview)=>renderToStaticMarkup(createElement(SummaryPriceChange,{change,preview}));
export const render=()=>renderToStaticMarkup(createElement(PriceSummary,{model:'B300',filters:{contractOptions:[]},billingType:'on_demand',onBillingTypeChange:()=>{},filterMetadataState:{status:'success'}}));`,resolveDir:process.cwd()},
  outfile:`${directory}/render.mjs`,bundle:true,format:'esm',platform:'node',packages:'external',jsx:'automatic',loader:{'.css':'empty'},logLevel:'silent',define:{'import.meta.env':'{"VITE_PRICE_DATA_MODE":"api"}'},
  plugins:[{name:'price-response-fixture',setup(build){build.onLoad({filter:/[\\/]hooks[\\/]usePriceData\.js$/},()=>({contents:`export default function usePriceData(resource){return {status:'success',retry:()=>{},data:resource==='summary'?{min:1,median:2,max:3,empty:false}:[{id:'real-provider',name:'실제 응답 회사',configurations:[{id:'one',billing_type:'on_demand',price_status:'VALID',normalized_price_usd_per_gpu_hour:1}]}]};}`,loader:'js'}));}}]});
const {render,renderChange}=await import(pathToFileURL(`${directory}/render.mjs`));
test('요약은 모델·계약과 서버 중앙값·가격 범위를 표시하고 가짜 변동이나 순위를 넣지 않음',()=>{
  const html=render();
  assert.equal((html.match(/class="price-summary-unit"/g)||[]).length,1);
  assert.match(html,/<h1 id="price-history-title">B300<span> · On-Demand<\/span><\/h1>/);
  assert.match(html,/aria-label="중앙값 \$2\.00"/);
  assert.match(html,/가격 범위<\/span><strong>\$1\.00 – \$3\.00/);
  assert.doesNotMatch(html,/예시 데이터|Daytona|Runpod|data-direction="up"|data-direction="down"/);
  assert.doesNotMatch(html,/summary-provider-ticker|summary-change-slot/);
  assert.doesNotMatch(html,/변동 없음|전일 비교 자료 없음|summary-provider-slot/);
});
test('동일 가격은 — 0.0으로 표시하고 데모 설명은 툴팁과 접근성 이름에 유지',()=>{
  const html=renderChange({direction:'same',amount:0,percent:0},true);
  assert.match(html,/>— 0\.0<\/span>/);
  assert.match(html,/title="시연용 예시 데이터의 전일 대비 값입니다\."/);
  assert.match(html,/aria-label="예시 데이터,/);
  assert.doesNotMatch(html,/변동 없음|>[^<]*0\.00/);
});
