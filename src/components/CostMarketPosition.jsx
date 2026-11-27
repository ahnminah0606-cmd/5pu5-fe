import { costAmount } from '../utils/costFormat.js';
import { costMarketPosition } from '../utils/costMarketPosition.js';
const labels = { aggressive: '공격형', balanced: '균형형', premium: '프리미엄', custom: '직접 입력' };
const count = value => Number.isInteger(value) && value >= 0 ? costAmount(value) : '미확인';
const money = value => value == null ? '—' : `${costAmount(value)}원`;

export default function CostMarketPosition({ result, strategy, customPrice, input }) {
  const view = costMarketPosition(result, strategy, customPrice);
  const market = result.market;
  return <section className="cost-market-position" aria-label="시장 대비 내 판매가 위치">
    <h3>시장 대비 내 판매가 위치</h3>
    <p className="cost-market-position-note">선택한 판매가를 계산 당시의 On-Demand 시장과 비교해요.</p>
    {view.status !== 'ready' ? <p className="cost-market-position-empty" role="status">{view.status === 'empty'
      ? '비교할 시장 가격 표본이 없어요. 판매가 선택과 기록 저장은 계속할 수 있어요.'
      : '시장 가격을 확인할 수 없어 위치를 표시하지 못했어요.'}</p> : <>
      <div className="cost-position-selection"><span>내 판매가 · {labels[strategy] || '전략 미선택'}</span><strong>{money(view.selectedPrice)}</strong></div>
      <p className="cost-position-comparison" role="status">{view.selectedPrice === null
        ? strategy === 'custom' ? '0보다 큰 판매가를 소수 둘째 자리까지 입력해 주세요.' : '선택한 전략의 판매가를 확인할 수 없어요.'
        : view.comparison}</p>
      {view.selectedPrice !== null && <div className="cost-position-chart" aria-hidden="true">
        <div className="cost-position-chart-row"><span>시장 범위</span><div className="cost-position-track">
          <span className="cost-position-market-band" style={{ left: `${view.position(view.values.min)}%`, width: `${view.position(view.values.max) - view.position(view.values.min)}%` }} />
          {view.values.p25 != null && view.values.p75 != null && <span className="cost-position-middle-band" style={{ left: `${view.position(view.values.p25)}%`, width: `${view.position(view.values.p75) - view.position(view.values.p25)}%` }} />}
          {view.values.median != null && <span className="cost-position-median" style={{ left: `${view.position(view.values.median)}%` }} />}
        </div></div>
        {view.cost !== null && <div className="cost-position-chart-row"><span>내 원가</span><div className="cost-position-track"><span className="cost-position-dot cost-position-dot-cost" style={{ left: `${view.position(view.cost)}%` }} /></div></div>}
        <div className="cost-position-chart-row"><span>내 판매가</span><div className="cost-position-track"><span className="cost-position-dot cost-position-dot-sale" style={{ left: `${view.position(view.selectedPrice)}%` }} /></div></div>
        <div className="cost-position-axis"><span>{money(view.low)}</span><span>{money(view.high)}</span></div>
      </div>}
      <dl className="cost-position-prices">
        {[['min', '시장 최저'], ['p25', '25% 가격'], ['median', '중앙값'], ['p75', '75% 가격'], ['max', '시장 최고']].map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{money(view.values[key])}</dd></div>)}
        <div className="cost-position-own-cost"><dt>내 시간당 원가</dt><dd>{money(view.cost)}</dd></div>
      </dl>
      <p className="cost-market-position-note">KRW / GPU 1장 / 1시간 · 계산에 사용한 환율 {money(input.fx_krw_per_usd)}/USD</p>
      <p className="cost-market-position-note">{market.snapshot_date || '기준일 미확인'} · 표본 상품 {count(market.sample_count)}개 · 사업자 {count(market.provider_count)}곳</p>
      <p className="cost-market-position-note">지역·사업자 필터를 적용하지 않은 시장이에요. 강조 구간은 25%~75% 가격 범위이며, 상품별 분포나 내 판매가의 정확한 순위를 뜻하지 않아요.</p>
    </>}
  </section>;
}
