import { costAmount } from '../utils/costFormat.js';

// 계산값은 모두 BE 결과다. 관계만 설명하고 합계·나눗셈·이익률 상한을 다시 계산하지 않는다.
export default function CostCalculationFlow({ result }) {
  const appliedMargin = typeof result.applied_target_margin_rate === 'number' && Number.isFinite(result.applied_target_margin_rate)
    ? `${costAmount(result.applied_target_margin_rate * 100)}%` : '—';
  return <section className="cost-calculation-flow" aria-label="계산 흐름">
    <h3>계산 흐름</h3>
    <p className="cost-flow-intro">입력한 비용이 시간당 원가와 최저 판매가 (목표 이익률 유지)로 이어지는 과정이에요.</p>
    <ol>
      <li>
        <div className="cost-flow-heading"><h4>월 총원가</h4><strong>{costAmount(result.monthly_total_cost_krw)}<small>원 / 월</small></strong></div>
        <p>월 운영비와 장비 감가상각을 더한 금액이에요.</p>
        <dl><div><dt>월 운영비</dt><dd>{costAmount(result.monthly_opex_krw)}원</dd></div><div><dt>월 감가상각</dt><dd>{costAmount(result.monthly_depreciation_krw)}원</dd></div></dl>
      </li>
      <li>
        <div className="cost-flow-heading"><h4>월 유상 GPU 시간</h4><strong>{costAmount(result.paid_gpu_hours)}<small>GPU 시간 / 월</small></strong></div>
        <p>GPU 수량·월 시간에 가용률과 유상가동률을 반영한, 요금을 받는 전체 GPU 시간이에요.</p>
      </li>
      <li>
        <div className="cost-flow-heading"><h4>시간당 원가</h4><strong>{costAmount(result.cost_per_gpu_hour_krw)}<small>원 / GPU 1장 / 1시간</small></strong></div>
        <p>월 총원가를 월 유상 GPU 시간으로 나눈 값이에요.</p>
      </li>
      <li>
        <div className="cost-flow-heading"><h4>최저 판매가 (목표 이익률 유지)</h4><strong>{costAmount(result.recommended_price_krw)}<small>원 / GPU 1장 / 1시간</small></strong></div>
        <p>시간당 원가 ÷ (1 − 적용 목표 매출총이익률)</p>
        <p>계산에 적용된 목표 매출총이익률 <b>{appliedMargin}</b></p>
      </li>
    </ol>
  </section>;
}
