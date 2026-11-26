import CostWarnings from './CostWarnings.jsx';
export const costAmount = value => typeof value === 'number' && Number.isFinite(value) ? new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 }).format(value) : '—';
export const strategyLabels = { aggressive: '공격형', balanced: '균형형', premium: '프리미엄', custom: '직접 입력' };
export default function CostCalculationResult({ result, input, label, setLabel, strategy, setStrategy, customPrice, setCustomPrice, saveState, onSave }) {
  return <div className="cost-live-result">
    <div className="cost-result-values"><div><span>시간당 원가</span><strong>{costAmount(result.cost_per_gpu_hour_krw)}<small>원</small></strong></div>
      <div><span>권장 판매가</span><strong>{costAmount(result.recommended_price_krw)}<small>원</small></strong></div></div>
    <p className="cost-result-unit">KRW / GPU 1장 / 1시간</p>
    {result.applied_target_margin_rate !== input.target_margin_rate && !result.warnings?.some(warning => warning.code === 'TARGET_MARGIN_CAPPED') && <p className="cost-card-note">계산에 적용된 목표 매출총이익률: {costAmount(result.applied_target_margin_rate * 100)}%</p>}
    <dl className="cost-example-assumptions"><div><dt>월 운영비</dt><dd>{costAmount(result.monthly_opex_krw)}원</dd></div><div><dt>월 감가상각</dt><dd>{costAmount(result.monthly_depreciation_krw)}원</dd></div>
      <div><dt>월 총원가</dt><dd>{costAmount(result.monthly_total_cost_krw)}원</dd></div><div><dt>월 유상 GPU 시간</dt><dd>{costAmount(result.paid_gpu_hours)}시간</dd></div></dl>
    {result.market?.prices_usd && <section className="cost-market-context" aria-label="원가 계산 기준 시장 가격"><h3>시장 가격 · On-Demand</h3><p>USD / GPU 1장 / 1시간 · {result.market.snapshot_date || '기준일 미확인'}</p>
      <dl>{[['min', '최저'], ['p25', '25% 가격'], ['median', '중앙값'], ['p75', '75% 가격'], ['max', '최고']].map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{result.market.prices_usd[key] == null ? '—' : `$${costAmount(result.market.prices_usd[key])}`}</dd></div>)}</dl>
    </section>}
    <CostWarnings warnings={result.warnings} />
    <fieldset className="cost-strategies" disabled={saveState.status === 'loading'}><legend>판매가 전략</legend>
      {result.strategies.map(item => <label key={item.strategy}><input type="radio" name="cost-strategy" value={item.strategy} checked={strategy === item.strategy} onChange={() => setStrategy(item.strategy)} />
        <span>{strategyLabels[item.strategy]}</span><strong>{costAmount(item.price_krw)}원</strong></label>)}
      <label><input type="radio" name="cost-strategy" value="custom" checked={strategy === 'custom'} onChange={() => setStrategy('custom')} /><span>직접 입력</span></label>
      {strategy === 'custom' && <label className="cost-field">직접 고른 판매가 (원 / GPU 1장 / 1시간)<input type="number" min="0.01" step="0.01" value={customPrice} onChange={event => setCustomPrice(event.target.value)} /></label>}
    </fieldset>
    <div className="cost-save-row"><label className="cost-field">기록 이름<input type="text" maxLength={100} value={label} onChange={event => setLabel(event.target.value)} placeholder="선택 입력" disabled={saveState.status === 'loading'} /></label>
      <button type="button" onClick={onSave} disabled={saveState.status === 'loading'}>{saveState.status === 'loading' ? '저장 중…' : '기록 저장'}</button></div>
    {saveState.status === 'error' && <p className="cost-field-error" role="alert">{saveState.message}</p>}
    {saveState.status === 'success' && <p role="status">기록을 저장했어요.</p>}
  </div>;
}
