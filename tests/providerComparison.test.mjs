import test from 'node:test';
import assert from 'node:assert/strict';
import { assignComparisonColors, comparisonCompanies, toggleProviderComparison, providerComparisonSeries, comparisonContractColor, demoProviderContractSeries } from '../src/utils/providerComparison.js';

const offering = (id, providerId = 'one', model = 'B300') => ({ id, providerId, providerName: providerId, model });
test('첫 회사들의 색은 파랑·분홍·보라 계열로 구별되고 재선택·정렬에도 바뀌지 않음', () => {
  const colors = assignComparisonColors({}, ['a', 'b', 'c']);
  assert.deepEqual(Object.values(colors), ['var(--comparison-blue)', 'var(--comparison-rose)', 'var(--comparison-violet)']);
  assert.equal(assignComparisonColors(colors, ['c', 'a']), colors);
  const expanded = assignComparisonColors(colors, ['a', 'd']);
  assert.equal(expanded.d, 'var(--comparison-green)');
  assert.equal(colors.d, undefined);
});
test('같은 사업자의 세 계약은 같은 계열의 서로 다른 농도를 쓰고 다른 사업자 계열과 구분된다', () => {
  const colors = assignComparisonColors({}, ['one','two']);
  assert.deepEqual(['ON_DEMAND','SPOT','RESERVATION'].map(type=>comparisonContractColor(colors.one,type)),
    ['var(--comparison-blue-light)','var(--comparison-blue-medium)','var(--comparison-blue-deep)']);
  assert.deepEqual(['on_demand','spot','reserved'].map(type=>comparisonContractColor(colors.two,type)),
    ['var(--comparison-rose-light)','var(--comparison-rose-medium)','var(--comparison-rose-deep)']);
});
test('데모 상품 관측은 계약당 한 선으로 묶되 실제 집계 응답은 사용하지 않는다', () => {
  const targets = [ ['a','on_demand'],['b','spot'],['c','reserved'],['d','reserved'],['e','reserved'] ]
    .map(([id,billingType])=>({...target(id),billingType,contractMonths:billingType==='reserved'?12: null}));
  const results = targets.map((item,i)=>response(item.offeringId,[['2026-12-01',[8,4,2,3,20][i]]]));
  const colors = assignComparisonColors({}, ['["B300","one"]']);
  const output = demoProviderContractSeries(targets, results, [], {billing_type:'all'}, colors);
  assert.equal(output.series.length,3);
  assert.deepEqual(output.series.map(line=>line.rows[0].median_price),[8,4,3]);
  assert.equal(output.series[2].rows[0].offering_count,3);
  assert.equal(new Set(output.series.map(line=>line.id)).size,3);
  assert.equal(demoProviderContractSeries(targets,results,[],{billing_type:'spot'},colors).series.length,1);
});
test('데모 대표 약정도 1년보다 최근 관측 상품 수가 많은 3년을 선택한다',()=>{
 const targets=[{...target('a'),billingType:'reserved',contractMonths:12},{...target('b'),billingType:'reserved',contractMonths:36},{...target('c'),billingType:'reserved',contractMonths:36}];
 const results=[response('a',[['2026-12-07',8]]),response('b',[['2026-12-07',2]]),response('c',[['2026-12-07',4]])];
 const {series}=demoProviderContractSeries(targets,results,[],{billing_type:'all'});
 assert.equal(series.length,1);assert.equal(series[0].offer.contractMonths,36);
 assert.equal(series[0].rows[0].median_price,3);assert.equal(series[0].rows[0].offering_count,2);
});
test('회사 3곳 이상도 선택 수만큼 비교, 한 회사를 해제해도 다른 회사·모델 보존', () => {
  let selected = [offering('h100', 'one', 'H100')];
  for (let i = 1; i <= 5; i++) selected = toggleProviderComparison(selected, [offering(`${i}-a`, `${i}`), offering(`${i}-b`, `${i}`)]);
  assert.equal(comparisonCompanies(selected.filter(item => item.model === 'B300')).length, 5);
  selected = toggleProviderComparison(selected, [offering('1-new', '1')]);
  assert.equal(selected.some(item => item.providerId === '1'), false);
  assert.equal(comparisonCompanies(selected.filter(item => item.model === 'B300')).length, 4);
  assert.equal(selected.some(item => item.model === 'H100'), true);
});

const target = (id, providerId = 'one') => ({ id: `B300:${id}`, offeringId: id, providerId, providerName: providerId, model: 'B300', color: 'purple' });
const response = (id, prices, status = 'success') => ({ offeringId: id, model: 'B300', status,
  data: { snapshotDate: '2026-11-15', rows: prices.map(([date, median_price]) => ({ date, median_price })) } });
test('상품별 단가에서 실제 중앙값 계산, 0원·짝수·홀수·같은 ID 중복·결측 날짜 보존', () => {
  const targets = ['a', 'b', 'c', 'd'].map(id => target(id));
  const results = [response('a', [['2026-11-09', 1], ['2026-11-11', 0]]), response('b', [['2026-11-09', 2], ['2026-11-11', 2]]),
    response('c', [['2026-11-09', 3], ['2026-11-11', 100]]), response('d', [['2026-11-09', 100]])];
  const before = JSON.stringify(results);
  const { series, current } = providerComparisonSeries([...targets, targets[0]], results, targets.map((item, i) => ({ ...item, price: [1, 2, 3, 100][i] })), { billing_type: 'spot' });
  assert.equal(series.length, 1);
  assert.equal(current.length, 1);
  assert.equal(current[0].price, 2.5);
  assert.equal(current[0].billingType, 'spot');
  assert.deepEqual(series[0].rows.map(row => [row.date, row.median_price, row.offering_count]), [['2026-11-09', 2.5, 4], ['2026-11-11', 2, 3]]);
  assert.equal(series[0].rows[1].min_price, 0);
  assert.equal(JSON.stringify(results), before);
});
test('사업자 3곳이면 선 3개, 실패한 사업자는 부분 표본으로 선을 만들지 않음', () => {
  const targets = [target('a', 'one'), target('b', 'one'), target('c', 'two'), target('d', 'three')];
  const results = ['a', 'b', 'c', 'd'].map((id, i) => response(id, [['2026-11-09', i + 1]]));
  assert.equal(providerComparisonSeries(targets, results, []).series.length, 3);
  const failed = [...results]; failed[1] = response('b', [], 'error');
  assert.deepEqual(providerComparisonSeries(targets, failed, []).series.map(line => line.label), ['two', 'three']);
  assert.equal(providerComparisonSeries(targets, [], []).series.length, 0);
});
