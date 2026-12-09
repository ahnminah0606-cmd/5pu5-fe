import test from 'node:test';
import assert from 'node:assert/strict';
import { quotePreviewDraft } from '../src/utils/quotePreview.js';
import { buildQuote } from '../src/utils/quoteModel.js';
import { buildViewContext, parseWorkspaceBatch, offeringForContext, fixedUsdGpuHour } from '../src/utils/workspaceContract.js';
import { historyLineDash } from '../src/utils/historyLineStyle.js';
import { historyPlotWindow } from '../src/utils/historyPeriod.js';

const calculatedCost = { exchange_rate:1315.2, minimum_krw_gpu_hour:4000 };
test('AI 고객 수량·기간·USD 단가는 같은 원가 환율의 KRW 미저장 견적 폼으로만 변환한다', () => {
  const equipment = { gpuCount:'72', exchangeRate:'1315.2' }, before = structuredClone(equipment);
  const draft = quotePreviewDraft({ page:'quote', customerTerms:{gpuCount:8, unitPriceUsd:3.57, note:'고객 제안'}, contractMonths:12 }, {calculatedCost, calculationId:9});
  const built = buildQuote(draft);
  assert.equal(built.valid, true);
  assert.deepEqual(built.body.lines[0], {calculation_id:9, gpu_count:8, months:12, unit_price_krw:4695.26});
  assert.equal(draft.note, '고객 제안'); assert.deepEqual(equipment,before);
  assert.throws(() => quotePreviewDraft({page:'quote', customerTerms:{gpuCount:8, unitPriceUsd:3, note:'n'}}, {}), /환율/);
});
test('기준 상품 단가·조정률을 사용하고 원가 기록이나 고객 수량을 임의 생성하지 않는다', () => {
  const draft = quotePreviewDraft({page:'quote', referencePrice:{index:0,changePercent:-10}}, {calculatedCost, offerings:[{fixed_usd_gpu_hour:5}]});
  assert.equal(draft.lines[0].unitPrice,'5918.40'); assert.equal(draft.lines[0].calculationId,''); assert.equal(draft.lines[0].gpuCount,'');
  assert.throws(() => quotePreviewDraft({page:'quote',offeringIndex:0}, {calculatedCost,offerings:[{}]}), /확정 단가/);
  assert.throws(() => quotePreviewDraft({page:'quote',contractMonths:121}, {calculatedCost}), /120개월/);
});
test('preview_document가 광고되고 실제 SSE 동작을 검사해 같은 고객 조건을 해석한다', () => {
  const {context}=buildViewContext({page:'cost', pages:['cost','quote'], capabilities:['preview_document'], costDraft:{model:'B300'}, hasCostResult:true});
  assert.deepEqual(context.capabilities,['preview_document']);
  const batch=parseWorkspaceBatch({revision:context.revision, actions:[{type:'preview_document',page:'quote',source:'cost_result',customer_terms:{gpu_count:8,unit_price_usd:3.57,note:'제안'},contract_months:12}]}, context);
  const draft=quotePreviewDraft(batch.actions[0], {calculatedCost,calculationId:9});
  assert.equal(draft.lines[0].gpuCount,'8'); assert.equal(draft.lines[0].months,'12');
});
test('즐겨찾기는 valid만 정규화 USD 확정 단가로 전달한다', () => {
  const item={id:'x',model:'H100',providerId:'runcrate',billing_type:'on_demand',gpu_count:8};
  for(const status of ['valid','starting_at','range','custom',undefined]) {
    const fixed=fixedUsdGpuHour({price_status:status,normalized_price_usd_per_gpu_hour:1.755});
    const row=offeringForContext(item,{favorite:true,fixedUsdGpuHour:fixed});
    assert.equal(row.fixed_usd_gpu_hour,status==='valid'?1.755:undefined);
  }
});
test('외부 주간 선은 일별 화면에서도 주간 경계·점선을 쓰고 존재하는 관측만 남긴다', () => {
  const line={id:'external:x',external:true,interval:'weekly',rows:[{date:'2026-11-02',median_price:3},{date:'2026-11-09',median_price:4}]};
  assert.equal(historyLineDash({...line,key:'ON_DEMAND'}),'3 5');
  const plotted=historyPlotWindow([line],'2026-12-08',1,'daily');
  assert.deepEqual(plotted.lines[0].rows.map(row=>row.date),['2026-11-02','2026-11-09']);
});
