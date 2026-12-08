// 2026-12-04 | 견적 화면의 공통 조각: 상태 표식, 이익률 막대, 합계, 품목, 시장 위치.
// 2026-12-07 | BE PR #118 응답(lines[].calculation, totals)에 맞춘다. 금액과 이익률은 응답 값을 그대로 보인다.
// 원가계산 화면의 결과 숫자(cost-result-values), 항목 목록(cost-example-assumptions), 시장 위치 그림(cost-position-*)을 그대로 쓴다.
import { bandScale, krw, rate, statusLabels } from '../../utils/quoteModel.js';

const finite = value => typeof value === 'number' && Number.isFinite(value);
const won = value => finite(value) ? value.toLocaleString('ko-KR', { maximumFractionDigits: 0 }) : '—';
const billingLabels = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved' };

export function StatusBadge({ status, expired = false }) {
  return <span className="quote-status-group">
    <span className={`quote-status quote-status-${status}`}>{statusLabels[status] || status}</span>
    {expired && <span className="quote-status quote-status-expired" title="유효기간이 지난 견적이에요. 보내려면 유효기간을 고쳐 주세요">기한 지남</span>}
  </span>;
}

// 원가 기록 저장 때의 원화 시장 분포 위에 제안 단가와 권장 판매가를 놓는다. 견적을 읽는 날의 시장이 아니다.
export function MarketPositionBand({ market, unitPrice, recommendedPrice }) {
  const prices = market?.prices_krw;
  const scale = bandScale(prices, [unitPrice, recommendedPrice]);
  if (!market) return <p className="cost-market-position-empty">원가 기록을 저장할 때 이 모델의 시장 표본이 없어 위치를 그리지 않았어요.</p>;
  if (!scale) return <p className="cost-market-position-empty">원화 시장 분포가 없어 위치를 그리지 않았어요.</p>;
  const at = scale.at;
  const stops = [['min', '시장 최저'], ['p25', '25% 가격'], ['median', '중앙값'], ['p75', '75% 가격'], ['max', '시장 최고']];
  return <section className="cost-market-position quote-market" aria-label="시장 대비 제안 단가 위치">
    <h3>시장 대비 제안 단가 위치</h3>
    <div className="cost-position-chart" aria-hidden="true">
      <div className="cost-position-chart-row"><span>시장 범위</span><div className="cost-position-track">
        <span className="cost-position-market-band" style={{ left: `${at(prices.min)}%`, width: `${at(prices.max) - at(prices.min)}%` }} />
        {finite(prices.p25) && finite(prices.p75) && <span className="cost-position-middle-band" style={{ left: `${at(prices.p25)}%`, width: `${at(prices.p75) - at(prices.p25)}%` }} />}
        {finite(prices.median) && <span className="cost-position-median" style={{ left: `${at(prices.median)}%` }} />}
      </div></div>
      {finite(recommendedPrice) && <div className="cost-position-chart-row"><span>권장 판매가</span><div className="cost-position-track"><span className="cost-position-dot cost-position-dot-cost" style={{ left: `${at(recommendedPrice)}%` }} /></div></div>}
      <div className="cost-position-chart-row"><span>제안 단가</span><div className="cost-position-track"><span className="cost-position-dot cost-position-dot-sale" style={{ left: `${at(unitPrice)}%` }} /></div></div>
      <div className="cost-position-axis"><span>{krw(scale.start)}</span><span>{krw(scale.end)}</span></div>
    </div>
    <dl className="cost-position-prices">
      {stops.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{krw(prices[key])}</dd></div>)}
      <div className="cost-position-own-cost"><dt>제안 단가</dt><dd>{krw(unitPrice)}</dd></div>
    </dl>
    <p className="cost-market-position-note">KRW / GPU 1장 / 1시간 · {billingLabels[market.billing_type] || market.billing_type} · {market.snapshot_date || '기준일 미확인'} · 표본 상품 {market.sample_count}개 · 사업자 {market.provider_count}곳</p>
    <p className="cost-market-position-note">원가 기록을 저장할 때의 시장이에요. 원화는 그 기록의 환율로 바꾼 값이에요.</p>
  </section>;
}

export function MarginMeter({ realized, target }) {
  const scaleMax = Math.max(.6, (target ?? 0) + .15, (realized ?? 0) + .05);
  const width = finite(realized) ? Math.max(0, Math.min(100, realized / scaleMax * 100)) : 0;
  const goal = finite(target) ? Math.min(100, target / scaleMax * 100) : null;
  // 목표 이익률보다 낮으면 주의, 원가보다 낮으면(음수) 손실로 칠한다.
  const tone = !finite(realized) ? '' : realized < 0 ? ' is-loss' : finite(target) && realized < target ? ' is-short' : ' is-ok';
  return <div className={`quote-margin${tone}`} role="meter" aria-valuemin={0} aria-valuemax={Math.round(scaleMax * 100)} aria-valuenow={finite(realized) ? Math.round(realized * 1000) / 10 : undefined}
    aria-label={`이익률 ${rate(realized)}, 목표 ${rate(target)}`}>
    <div className="quote-margin-bar"><span style={{ width: `${width}%` }} />{goal !== null && <i style={{ left: `${goal}%` }} title={`목표 ${rate(target)}`} />}</div>
    <div className="quote-margin-text"><span>이익률</span><strong>{rate(realized)}</strong><span>목표 {rate(target)}</span></div>
  </div>;
}

export function QuoteTotals({ totals, titleId }) {
  if (!totals) return null;
  return <section className="cost-card" aria-labelledby={titleId}>
    <div className="cost-card-heading"><h2 id={titleId}>합계</h2><span>서버가 계산한 값</span></div>
    <div className="cost-result-values">
      <div><span>월 금액</span><strong>{won(totals.monthly_krw)}<small>원</small></strong></div>
      <div><span>전체 금액</span><strong>{won(totals.total_krw)}<small>원</small></strong></div>
    </div>
    <dl className="cost-example-assumptions quote-totals-facts">
      <div><dt>GPU 수</dt><dd>{totals.gpu_count}장</dd></div>
      <div><dt>원가</dt><dd>{krw(totals.cost_krw)}</dd></div>
      <div><dt>이익률</dt><dd className={finite(totals.margin_rate) && totals.margin_rate < 0 ? 'quote-loss-text' : ''}>{rate(totals.margin_rate)}</dd></div>
      <div><dt>이익률 계산</dt><dd>1 − 원가 ÷ 전체 금액</dd></div>
    </dl>
  </section>;
}

export function QuoteLine({ line, index }) {
  const calculation = line.calculation;
  return <article className="quote-line" aria-label={`품목 ${index + 1} ${line.gpu_model}`}>
    <div className="cost-flow-heading">
      <h3>품목 {line.line_no ?? index + 1} · {line.gpu_model} {line.gpu_count}장, {line.months}개월</h3>
      <strong>{krw(line.unit_price_krw)}<small>GPU 1장 1시간 제안 단가</small></strong>
    </div>
    <p className="cost-market-position-note">원가 기록 ‘{calculation.label}’ · 시간당 원가 {krw(calculation.cost_per_gpu_hour_krw)} · 월 {calculation.billing_hours}시간 과금</p>
    <dl className="cost-position-prices">
      <div><dt>월 금액</dt><dd>{krw(line.monthly_krw)}</dd></div>
      <div><dt>품목 금액</dt><dd>{krw(line.total_krw)}</dd></div>
      <div><dt>권장 판매가</dt><dd title="원가 ÷ (1 − 목표 이익률)">{krw(calculation.recommended_price_krw)}</dd></div>
    </dl>
    {/* 목표선은 BE가 권장 판매가와 미달 판단에 실제로 쓴 값(0.9 상한 적용)이다. 예전 응답에는 없어서 입력값으로 대신한다. */}
    <MarginMeter realized={line.margin_rate} target={calculation.applied_target_margin_rate ?? calculation.target_margin_rate} />
    {line.warnings.length > 0 && <ul className="cost-field-warnings quote-line-warnings">{line.warnings.map(item => <li key={item.code} className={item.code === 'UNIT_PRICE_BELOW_COST' ? 'quote-loss-text' : ''}>{item.message}</li>)}</ul>}
    <MarketPositionBand market={calculation.market} unitPrice={line.unit_price_krw} recommendedPrice={calculation.recommended_price_krw} />
  </article>;
}
