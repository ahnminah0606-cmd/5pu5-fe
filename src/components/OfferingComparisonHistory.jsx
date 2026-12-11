// 실제 모드는 PRICE-002 원본, 데모 모드만 명시적으로 요청한 시연 시계열을 사용한다.
import { useEffect, useState } from 'react';
import { useChartCurrency } from './ChartCurrencyToggle.jsx';
import useProviderHistory from '../hooks/useProviderHistory.js';
import useFavoriteHistory from '../hooks/useFavoriteHistory.js';
import { providerHistorySeries } from '../utils/providerHistory.js';
import { favoriteGraphOffers, favoriteHistoryTargets, favoriteHistorySeries } from '../utils/favoriteGraph.js';
import { offeringName } from '../utils/offeringName.js';
import { contractTermLabel } from '../utils/contractTerms.js';
import { favoriteOfferingKey } from '../utils/favoriteOfferings.js';
import { assignComparisonColors, comparisonCompanies, comparisonCompanyKey, demoProviderContractSeries } from '../utils/providerComparison.js';
import PriceHistoryPlot from './PriceHistoryPlot.jsx';
import { priceDataMode } from '../services/priceApi.js';
import { demoComparisonHistories } from '../utils/demoComparisonHistory.js';
import { historyCadence, historyGaps } from '../utils/historyCadence.js';
import PricePeriodPicker from './PricePeriodPicker.jsx';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardAction } from './ui/card.jsx';
import { Button } from './ui/button.jsx';

export default function OfferingComparisonHistory({ model, selections, selectedProviders = comparisonCompanies(selections), selectionCount = comparisonCompanies(selections).length, product = null, providers, query, ready, onClear }) {
  const display = useChartCurrency();
  const [months, setMonths] = useState(1), [retry, setRetry] = useState(0);
  // 비슷한 난수 색 대신 명도·색상이 다른 팔레트를 사용하고 재선택 시에도 같은 색을 유지한다.
  const activeSelections = product ? [product] : selections;
  const activeCount = product ? 1 : selectionCount;
  const title = product ? '선택 상품 가격 추이' : '선택한 판매처 가격 추이';
  const companyKeys = comparisonCompanies(activeSelections).map(comparisonCompanyKey);
  const colorsKey = JSON.stringify(companyKeys);
  const [storedColors, setStoredColors] = useState({});
  const colors = assignComparisonColors(storedColors, companyKeys);
  useEffect(() => { setStoredColors(previous => assignComparisonColors(previous, JSON.parse(colorsKey))); }, [colorsKey]);
  // 상품 이력 조회 헬퍼의 색 검증은 통과시키고 실제 표시색은 회사별 집계 후 지정한다.
  const hues = Object.fromEntries(activeSelections.map(item => [favoriteOfferingKey(item), 275]));
  const targets = favoriteHistoryTargets(activeSelections, model, hues, providers);
  // 재고 옵션만 PRICE-003 전용이다. 실제 가격·국가·약정 필터는 이력에도 유지한다.
  const { include_unknown_stock, ...filters } = query;
  const cadence = historyCadence(priceDataMode);
  const historyQuery = { ...filters, period_months: months, interval: cadence.interval, tz: cadence.timeZone, statistic: 'median' };
  const preview = priceDataMode === 'demo';
  const isCustom = query.billing_type === 'custom';
  const fetched = useProviderHistory(selectedProviders, historyQuery, !isCustom && !product && !preview && ready && selectedProviders.length > 0, retry);
  const productHistory = useFavoriteHistory(targets, historyQuery, !isCustom && Boolean(product) && !preview && ready, retry);
  const validProviders = providers.map(provider => ({ ...provider, configurations: provider.configurations.filter(row => row.billing_type !== 'custom'
    && (preview || ['valid', 'VALID', 'confirmed'].includes(row.price_status))) }));
  const currentOffers = favoriteGraphOffers(validProviders, activeSelections, model, hues, { term: query.contract_months });
  const history = isCustom ? { status: 'success', results: [] } : preview ? { status: ready ? 'success' : 'loading', results: demoComparisonHistories(targets, currentOffers, months) } : product ? productHistory : fetched;
  const demoSeries = demoProviderContractSeries(targets, preview ? history.results : [], currentOffers, { ...query,contract_months:null }, colors);
  const series = isCustom ? [] : product ? favoriteHistorySeries(targets, history.results).map(line => ({ ...line, solid: true })) : preview ? demoSeries.series : providerHistorySeries(selectedProviders, history.results, colors);
  const current = isCustom ? [] : preview ? product ? currentOffers : demoSeries.current : [];
  const snapshotDate = series.map(line => line.snapshotDate).filter(Boolean).sort().at(-1) || null;
  const pending = !isCustom && activeCount > 0 && (!ready || ((product || selectedProviders.length > 0) && history.status === 'loading'));
  const failures = history.results.filter(result => result.status === 'error').length;
  const noHistory = history.status === 'success' && activeCount > 0 && !series.length && !failures;
  const legend = [...new Map(series.map(line => [comparisonCompanyKey(line.offer), { key:comparisonCompanyKey(line.offer),provider:line.offer.providerName,
    lines:series.filter(other => comparisonCompanyKey(other.offer) === comparisonCompanyKey(line.offer)) }])).values()];
  return <Card as="section" className="offering-comparison-chart" aria-labelledby="offering-comparison-title">
    <CardHeader className="comparison-panel-heading"><CardTitle id="offering-comparison-title">{title}</CardTitle>
      <CardAction><PricePeriodPicker className="comparison-periods" value={months} label="사업자 비교 조회 기간" onChange={setMonths} /></CardAction>
      <CardDescription className="comparison-chart-caption"><span>{display.currency} / GPU 1장 / 1시간</span><span>{activeCount > 0 && <Button variant="ghost" size="sm" onClick={onClear}>선택 해제</Button>}</span></CardDescription>
    </CardHeader>
    <CardContent className="comparison-chart-body">
    {!product && series.length > 0 && <div className="comparison-contract-legend" aria-label="사업자별 계약 유형 범례">{legend.map(group => <div key={group.key}>
      <strong>{group.provider}</strong>{[...new Map(group.lines.map(line => [line.key,line])).values()].map(line => <span key={line.key}><i style={{background:line.color}}/>{({ON_DEMAND:'On-Demand',SPOT:'Spot',RESERVATION:'Reserved'})[line.key]}{line.key==='RESERVATION'?` · ${line.offer.contractMonths==null?'기간 미확인':contractTermLabel(line.offer.contractMonths)}`:''}</span>)}
    </div>)}</div>}
    <div className="comparison-chart-status" role="status" aria-live="polite">{isCustom ? '' : pending ? '선택한 대상의 가격 이력을 불러오는 중…' : !activeCount ? ''
      : product ? failures || history.status === 'error' ? <>상품 가격 이력을 불러오지 못했어요. <button type="button" onClick={() => setRetry(value => value + 1)}>다시 시도</button></>
        : noHistory ? '선택한 상품의 공개 가격 이력이 없어요.' : `${product.providerName} · ${offeringName(product.name, model, product.gpu_count)} · ${cadence.label} 단가`
      : !selectedProviders.length ? '비교할 사업자를 선택하세요.'
        : failures || history.status === 'error' ? <>일부 사업자의 이력을 불러오지 못해 해당 사업자의 추이선은 표시하지 않습니다. <button type="button" onClick={() => setRetry(value => value + 1)}>다시 시도</button></>
          : noHistory ? current.length ? '가격 이력이 없어 현재 중앙값만 표시합니다.' : '선택한 사업자의 공개 가격 이력이 없어요.' : `사업자·계약 유형별 ${cadence.label} 중앙값 · Reserved는 최근 관측 상품 수가 가장 많은 약정`}</div>
    {series.some(line=>historyGaps(line.rows,cadence.interval).length>0) && <p className="comparison-gap-caption">점선: 관측 없는 구간의 앞뒤 관측 연결</p>}
    <PriceHistoryPlot priceRangePadding={display.currency === 'USD' ? 0.5 : null} priceTickStep={display.currency === 'USD' ? 0.5 : null} minPlotHeight={460} currency={display.currency} conversionFactor={display.factor} compact balancedInsets keepEmptyFrame fillContainer independentReveal connectGaps key={JSON.stringify([model, historyQuery, product ? favoriteOfferingKey(product) : 'providers'])} series={series} currentOffers={current} snapshotDate={snapshotDate} months={months}
      emptyMessage={isCustom ? 'Custom 상품은 가격 추이를 제공하지 않아요.' : !activeCount ? '비교할 사업자나 상품을 선택하세요' : ''}
      interval={cadence.interval} timeZone={cadence.timeZone} description={`${model} ${title}`} overlayKey={JSON.stringify([series, current])} />
    </CardContent>
  </Card>;
}
