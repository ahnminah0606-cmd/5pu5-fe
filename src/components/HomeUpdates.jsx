import usePriceData from '../hooks/usePriceData.js';
import { useChartCurrency } from './ChartCurrencyToggle.jsx';
import { formatChartPrice } from '../utils/chartCurrency.js';
import HomeNewsBar from './HomeNewsBar.jsx';

function ModelQuote({ model, region, active, onSelect }) {
  const display = useChartCurrency();
  const state = usePriceData('summary', { gpu_model: model, region, billing_type: 'on_demand', currency:display.currency, tz: 'Asia/Seoul' }, { enabled: active });
  const value = state.data?.min;
  const price = value => Number.isFinite(value) ? formatChartPrice(value,display.currency) : '미제공';
  return <button type="button" className="home-model-quote" data-agent-model={model} data-workspace-sector="market"
    data-agent-chart={JSON.stringify({ type: 'summary', title: `${model} 시장 가격 요약`, currency: display.currency,
      status: state.status, min: state.data?.min, median: state.data?.median, max: state.data?.max,
      snapshotDate: state.data?.snapshot_date, providerCount: state.data?.provider_count })} onClick={() => onSelect(model)} aria-label={`${model} 가격 비교 보기`}>
    <span className="home-model-name">{model}</span><span className="home-model-min"><small>최저</small><strong>{state.status === 'loading' ? '불러오는 중' : state.status === 'error' ? '조회 실패' : Number.isFinite(value) ? formatChartPrice(value, display.currency) : '가격 미제공'}</strong></span>
    {state.status==='success' && <span className="home-model-metrics"><span>중앙값 <b>{price(state.data?.median)}</b></span><span>범위 {price(state.data?.min)} ~ {price(state.data?.max)}</span></span>}
    {state.data?.provider_count != null && <small>사업자 {state.data.provider_count}곳</small>}
  </button>;
}
export default function HomeUpdates({ active, models, region = 'all', onModelSelect, onOpenNews, onCompare }) {
  const display = useChartCurrency();
  const selected = ['B300', 'GB300 NVL72', 'GB200 NVL72'].filter(model => models.includes(model));
  return <div className="home-updates">
    <div className="home-market-bar" aria-label="모델별 On-Demand 최저가">
      <div className="home-market-heading"><strong>가격 현황</strong><span>On-Demand 최저가 · {display.currency} / GPU 1장 / 1시간</span></div>
      <div className="home-market-quotes">{selected.map(model => <ModelQuote key={model} model={model} region={region} active={active} onSelect={onModelSelect} />)}</div>
      <button type="button" className="home-market-all" onClick={onCompare}>전체 비교</button>
    </div>
    <HomeNewsBar onOpen={onOpenNews} />
  </div>;
}
