import { useEffect, useState } from 'react';
import usePriceData from '../hooks/usePriceData.js';
import { priceDataMode } from '../services/priceApi.js';
import { fetchUsdKrw } from '../services/fxApi.js';
import { getPublicSettings } from '../services/publicSettings.js';
import { GPU_MODELS } from '../utils/gpuModels.js';
import useMarketTicker from '../hooks/useMarketTicker.js';
import { useChartCurrency } from './ChartCurrencyToggle.jsx';
import { formatChartPrice } from '../utils/chartCurrency.js';
import { snapshotChange, snapshotFx } from '../utils/marketSnapshot.js';
import './market-snapshot.css';

const settings = getPublicSettings();
function ModelQuote({ model, active, visible, onNext, strip = false }) {
  const display = useChartCurrency();
  // 주식 시세처럼 모델 간 같은 조건을 비교한다. 본문 필터·선택 모델은 바꾸지 않는다.
  const summary = usePriceData('summary', { gpu_model: model, currency: display.currency,
    billing_type: 'on_demand', region: 'all', provider: 'all' }, { enabled: active });
  const ready = summary.status === 'success';
  const change = ready ? snapshotChange(summary.data) : {text:'변동 미제공',direction:'unknown'};
  const price = ready && Number.isFinite(summary.data?.median) ? formatChartPrice(summary.data.median,display.currency)
    : !active ? '가격 미제공' : summary.status === 'loading' ? '불러오는 중' : summary.status === 'error' ? '조회 실패' : '가격 미제공';
  const basis = ['On-Demand · 전체 국가·사업자', `${display.currency} / GPU 1장 / 1시간 중앙값`,
    summary.data?.snapshot_date ? `기준일 ${summary.data.snapshot_date}` : '',
    summary.data?.previous?.snapshot_date ? `직전 수집 ${summary.data.previous.snapshot_date} 대비` : '직전 수집값 미제공',
    priceDataMode === 'demo' ? '확인용 예시 데이터' : '', summary.status === 'error' ? '가격을 불러오지 못했어요.' : '',
    strip ? '' : '누르면 다음 모델 시세'].filter(Boolean).join(' · ');
  const Tag = strip ? 'div' : 'button';
  return <Tag type={strip ? undefined : 'button'} className="market-snapshot-quote" hidden={!visible} title={basis}
    aria-label={`${model} 시세 ${price} ${change.text}${strip ? '' : ' · 다음 모델 시세 보기'}`} onClick={strip ? undefined : onNext}>
    <strong>{model}</strong><span className="market-snapshot-value">{price}</span>
    <span className={`market-snapshot-change is-${change.direction}`}>{change.text}</span>
  </Tag>;
}

export default function MarketSnapshot({ active, model, models = GPU_MODELS, mode = 'single' }) {
  const names = [...new Set((models.length ? models : GPU_MODELS))];
  const ticker = useMarketTicker(names, model, active && mode === 'single');
  const [fxState,setFxState] = useState({status:'idle',data:null});
  useEffect(() => {
    if (!active || mode === 'strip' || priceDataMode !== 'api') return;
    let current = true;
    setFxState({status:'loading',data:null});
    fetchUsdKrw({baseUrl:settings.costApiBaseUrl}).then(data => {if(current)setFxState({status:'success',data});},
      () => {if(current)setFxState({status:'error',data:null});});
    return () => {current = false;};
  },[active, mode]);
  const fx = snapshotFx(fxState.data);
  return <div className={`market-snapshot${mode === 'strip' ? ' market-snapshot-strip' : ''}`} aria-label={mode === 'fx' ? '환율' : 'GPU 모델 순환 시세와 환율'}>
    {mode !== 'fx' && <div className="market-snapshot-price" aria-live="off" onMouseEnter={() => ticker.setHovered(true)} onMouseLeave={() => ticker.setHovered(false)}
      onFocus={() => ticker.setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) ticker.setFocused(false); }}>
      <div className="market-snapshot-viewport" tabIndex={mode === 'strip' ? 0 : undefined} aria-label={mode === 'strip' ? 'GPU 모델별 시세 · 좌우로 이동' : undefined}>
        <div className="market-snapshot-track" data-paused={!ticker.playing || ticker.reducedMotion}>
          {names.map(name => <ModelQuote key={name} model={name} active={active} strip={mode === 'strip'} visible={mode === 'strip' || ticker.current === name} onNext={ticker.next} />)}
        </div>
      </div>
      {names.length > 1 && <button type="button" className="market-ticker-control" disabled={ticker.reducedMotion} aria-pressed={!ticker.playing || ticker.reducedMotion}
        aria-label={ticker.reducedMotion ? '동작 줄이기 설정으로 시세 자동 전환 정지됨' : ticker.playing ? '시세 자동 전환 일시정지' : '시세 자동 전환 시작'}
        title={ticker.reducedMotion ? '동작 줄이기 설정 · 시세를 누르면 다음 모델' : ticker.playing ? '자동 전환 일시정지' : '자동 전환 시작'} onClick={ticker.toggle}>
        <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">{ticker.playing && !ticker.reducedMotion
          ? <><rect x="2" y="1.5" width="2.5" height="9" rx=".6"/><rect x="7.5" y="1.5" width="2.5" height="9" rx=".6"/></>
          : <path d="m3 1.5 7 4.5-7 4.5z" />}</svg>
      </button>}
    </div>}
    {mode !== 'strip' && <div className="market-snapshot-fx" title={fx ? `1 USD · ${fx.date || '기준일 미제공'} · ${fx.source}${fx.stale ? ' · 최근 고시값' : ''}` : priceDataMode === 'demo' ? '확인용 데모에는 실제 환율 API가 연결되지 않았어요.' : '은행 고시 환율을 제공받지 못했어요.'}>
      <span className={`market-snapshot-dot${fx ? fx.stale ? ' is-stale' : ' is-ready' : ''}`} aria-hidden="true" />
      <span>환율 {fx ? `${fx.text}원` : fxState.status === 'loading' ? '불러오는 중' : '미제공'}</span>
    </div>}
  </div>;
}
