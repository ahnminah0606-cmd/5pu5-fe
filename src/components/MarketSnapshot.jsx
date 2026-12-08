import { useEffect, useState } from 'react';
import usePriceData from '../hooks/usePriceData.js';
import { priceDataMode, priceFilterQuery } from '../services/priceApi.js';
import { fetchUsdKrw } from '../services/fxApi.js';
import { getPublicSettings } from '../services/publicSettings.js';
import { selectedReservedTerm, contractTermLabel } from '../utils/contractTerms.js';
import { useChartCurrency } from './ChartCurrencyToggle.jsx';
import { formatChartPrice } from '../utils/chartCurrency.js';
import { snapshotChange, snapshotFx } from '../utils/marketSnapshot.js';
import './market-snapshot.css';

const settings = getPublicSettings();
const billingLabels = {on_demand:'On-Demand',spot:'Spot',reserved:'Reserved'};

export default function MarketSnapshot({active,model,filters,billingType,contractMonths,filterMetadataState}) {
  const display = useChartCurrency();
  const term = selectedReservedTerm(filters.contractOptions || [],contractMonths,true);
  const query = {...priceFilterQuery(model,filters),currency:display.currency,billing_type:billingType,
    contract_months:billingType === 'reserved' ? term : null};
  const summary = usePriceData('summary',query,{enabled:active && filterMetadataState.status === 'success'});
  const [fxState,setFxState] = useState({status:'idle',data:null});
  useEffect(() => {
    if (!active || priceDataMode !== 'api') return;
    let current = true;
    setFxState({status:'loading',data:null});
    fetchUsdKrw({baseUrl:settings.costApiBaseUrl}).then(data => {if(current)setFxState({status:'success',data});},
      () => {if(current)setFxState({status:'error',data:null});});
    return () => {current = false;};
  },[active]);
  const ready = filterMetadataState.status === 'success' && summary.status === 'success';
  const loading = filterMetadataState.status === 'loading' || summary.status === 'loading' && filterMetadataState.status === 'success';
  const change = ready ? snapshotChange(summary.data) : {text:'변동 미제공',direction:'unknown'};
  const fx = snapshotFx(fxState.data);
  const price = ready && Number.isFinite(summary.data?.median) ? formatChartPrice(summary.data.median,display.currency) : loading ? '불러오는 중' : '가격 미제공';
  const basis = [billingLabels[billingType],billingType === 'reserved' && term != null ? contractTermLabel(term) : '',
    `${display.currency} / GPU 1장 / 1시간 중앙값`,summary.data?.snapshot_date ? `기준일 ${summary.data.snapshot_date}` : '',
    summary.data?.previous?.snapshot_date ? `직전 수집 ${summary.data.previous.snapshot_date} 대비` : '직전 수집값 미제공',
    priceDataMode === 'demo' ? '확인용 예시 데이터' : ''].filter(Boolean).join(' · ');
  return <div className="market-snapshot" aria-label="선택 모델 시세와 환율">
    <div className="market-snapshot-price" title={basis}>
      <strong>{model}</strong><span className="market-snapshot-value">{price}</span>
      <span className={`market-snapshot-change is-${change.direction}`}>{change.text}</span>
    </div>
    <div className="market-snapshot-fx" title={fx ? `1 USD · ${fx.date || '기준일 미제공'} · ${fx.source}${fx.stale ? ' · 최근 고시값' : ''}` : priceDataMode === 'demo' ? '확인용 데모에는 실제 환율 API가 연결되지 않았어요.' : '은행 고시 환율을 제공받지 못했어요.'}>
      <span className={`market-snapshot-dot${fx ? fx.stale ? ' is-stale' : ' is-ready' : ''}`} aria-hidden="true" />
      <span>환율 {fx ? `${fx.text}원` : fxState.status === 'loading' ? '불러오는 중' : '미제공'}</span>
    </div>
  </div>;
}
