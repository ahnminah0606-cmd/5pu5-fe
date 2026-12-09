import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { companionSummaryQuery } from '../src/utils/companionSummary.js';
const directory = await mkdtemp(`${process.cwd()}/node_modules/.cache/companion-summary-`);
after(() => rm(directory, { recursive:true, force:true }));
await build({stdin:{contents:`import {createElement} from 'react';import {renderToStaticMarkup} from 'react-dom/server';import Companion from './src/components/CompanionSummary.jsx';export const render=props=>renderToStaticMarkup(createElement(Companion,props));`,resolveDir:process.cwd()},outfile:`${directory}/render.mjs`,bundle:true,format:'esm',platform:'node',packages:'external',jsx:'automatic',logLevel:'silent'});
const {render}=await import(pathToFileURL(`${directory}/render.mjs`));
test('반대 통화로 같은 비가격 조건을 조회하고 가격 범위 숫자는 다른 통화에 재사용하지 않는다',()=>{
  const query={gpu_model:'B300',currency:'USD',billing_type:'reserved',contract_months:12,provider:'example',region:'KR'};
  assert.deepEqual(companionSummaryQuery(query),{...query,currency:'KRW'});
  assert.equal(companionSummaryQuery({...query,currency:'KRW'}).currency,'USD');
  assert.equal(query.currency,'USD');
  assert.equal(companionSummaryQuery({...query,price_min:0}),null);
  assert.equal(companionSummaryQuery({...query,price_max:20}),null);
});
test('서버 원화 금액을 원 단위로 표시하고 달러·결측·0원·다른 기준일·오류를 구분한다',()=>{
  const state={status:'success',data:{median:13744.25,min:8000,max:25000,snapshot_date:'2026-12-07'}};
  const html=render({currency:'KRW',state,snapshotDate:'2026-12-08'});
  assert.match(html,/₩13,744/);assert.match(html,/₩8,000 – ₩25,000/);assert.match(html,/2026-12-07/);
  assert.match(render({currency:'USD',state:{status:'success',data:{median:0,min:0,max:1}}}),/\$0\.00/);
  assert.match(render({currency:'KRW',state:{status:'success',data:{median:null}}}),/원화 없음/);
  assert.match(render({currency:'KRW',state:{status:'error',retry:()=>{}}}),/다시 시도/);
  assert.match(render({currency:'KRW',state:{status:'unavailable'}}),/가격 범위를 해제/);
});
test('환율 기준일 안내는 원화 금액의 hover 도움말에만 둔다', () => {
  const state={status:'success',data:{median:13744.25,min:8000,max:25000}};
  const fxBasis='최근 수집 환율 · 2026.12.08 기준';
  const html=render({currency:'KRW',state,fxBasis});
  assert.match(html,/title="최근 수집 환율 · 2026.12.08 기준"/);
  assert.match(html,/tabindex="0"/);
  assert.doesNotMatch(html,/>최근 수집 환율/);
  assert.doesNotMatch(render({currency:'USD',state,fxBasis}),/title=|tabindex=/);
  assert.doesNotMatch(render({currency:'KRW',state:{status:'error',retry:()=>{}},fxBasis}),/title=|tabindex=/);
});
