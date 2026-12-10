import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,writeFile,rm,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
await mkdir('node_modules/.cache',{recursive:true});
const dir=await mkdtemp(`${process.cwd()}/node_modules/.cache/search-briefing-`);
after(()=>rm(dir,{recursive:true,force:true}));
await writeFile(`${dir}/session.mjs`,`export let session={status:'signed-out',revision:'guest',requireLogin(){}};export const setSession=v=>session=v;export default()=>session;`);
await writeFile(`${dir}/chat.mjs`,`export let state={messages:[],pending:false,error:'',stage:'',send:async()=>true,stop(){},retry(){}};export const setChat=v=>state={...state,...v};export default()=>state;`);
await writeFile(`${dir}/mode.mjs`,`export const isAgentPreview=false;`);
await build({stdin:{contents:`import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import Briefing from './src/components/SearchAiBriefing.jsx';export const render=()=>renderToStaticMarkup(React.createElement(Briefing,{question:'B300 가격',model:'B300'}));`,resolveDir:process.cwd()},outfile:`${dir}/render.mjs`,bundle:true,format:'esm',platform:'node',packages:'external',jsx:'automatic',loader:{'.css':'empty'},logLevel:'silent',plugins:[{name:'search-fixtures',setup(b){for(const [filter,file] of [[/useAuthSession\.js$/,'session'],[/useAgentChat\.js$/,'chat'],[/services\/agentApi\.js$/,'mode']]) b.onResolve({filter},()=>({path:`${dir}/${file}.mjs`,external:true}));}}]});
const {render}=await import(pathToFileURL(`${dir}/render.mjs`));
const {setSession}=await import(pathToFileURL(`${dir}/session.mjs`));
const {setChat}=await import(pathToFileURL(`${dir}/chat.mjs`));
test('로그아웃/계정 전환에는 이전 브리핑을 노출하지 않고 로그인 안내를 제공한다',()=>{
 setChat({messages:[{id:'private',role:'assistant',content:'이전계정 비공개답변',status:'completed'}]});
 setSession({status:'signed-out',revision:'guest',requireLogin(){}});
 const html=render();assert.match(html,/로그인하고 질문하기/);assert.doesNotMatch(html,/이전계정 비공개답변/);
});
test('검색 AI 브리핑은 긴 답변 펼침과 추가 질문, 유효 출처 링크를 제공한다',()=>{
 setSession({status:'signed-in',revision:'account1',requireLogin(){}});
 setChat({messages:[{id:'answer',role:'assistant',content:'가격을 확인하세요. '.repeat(90),status:'completed',sources:[{url:'https://example.com/gpu',title:'가격 출처'},{url:'javascript:alert(1)',title:'잘못된 링크'}]}]});
 const html=render();assert.match(html,/펼쳐서 더보기/);assert.match(html,/aria-expanded="false"/);assert.match(html,/AI 브리핑에 추가 질문/);assert.match(html,/https:\/\/example.com\/gpu/);assert.doesNotMatch(html,/javascript:|잘못된 링크/);
});
