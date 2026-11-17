import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const compiled=await build({entryPoints:['src/services/summaryPreview.js'],bundle:true,format:'esm',platform:'node',write:false,logLevel:'silent'});
const {demoSummaryPresentation}=await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
test('B300 요약 표본과 동일한 가격으로 서로 다른 3개 회사를 시연',()=>{
  const result=demoSummaryPresentation({gpu_model:'B300',billing_type:'on_demand',region:'all',provider:'all'});
  assert.deepEqual(result.entries.map(row=>[row.name,row.price]),[['Daytona',7.1],['Runpod',8.99],['GPU.ai',11.24]]);
  assert.ok(result.entries.every(row=>row.logo));
  assert.deepEqual(result.previous,{min:6.95,median:9.07,max:11.44});
});
test('다른 조건의 전일 예시를 재사용하지 않으며 빈 모델을 합성하지 않음',()=>{
  for(const filter of [{region:'US'},{provider:'runpod'},{price_min:5},{gpu_count_min:2},{memory_gb_min:80}]){
    assert.deepEqual(demoSummaryPresentation({gpu_model:'B300',billing_type:'on_demand',...filter}),{entries:[],previous:null});
  }
  assert.deepEqual(demoSummaryPresentation({gpu_model:'VR200 NVL72',billing_type:'on_demand'}),{entries:[],previous:null});
});
