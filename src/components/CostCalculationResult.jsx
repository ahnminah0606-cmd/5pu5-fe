import CostWarnings from './CostWarnings.jsx';
import GroupedNumberInput from './GroupedNumberInput.jsx';
import CostCalculationFlow from './CostCalculationFlow.jsx';
import CostMarketPosition from './CostMarketPosition.jsx';
import { costAmount } from '../utils/costFormat.js';
export { costAmount } from '../utils/costFormat.js';
export const strategyLabels = { aggressive: '공격형', balanced: '균형형', premium: '프리미엄', custom: '직접 입력' };
export default function CostCalculationResult({ result, input, label, setLabel, strategy, setStrategy, customPrice, setCustomPrice, saveState, onSave, saveDisabled = false, saveHint = '' }) {
  return <div className="cost-live-result">
    <div className="cost-result-values"><div><span>시간당 원가</span><strong>{costAmount(result.cost_per_gpu_hour_krw)}<small>원</small></strong></div>
      <div><span>권장 판매가</span><strong>{costAmount(result.recommended_price_krw)}<small>원</small></strong></div></div>
    <p className="cost-result-unit">KRW / GPU 1장 / 1시간</p>
    {result.applied_target_margin_rate !== input.target_margin_rate && !result.warnings?.some(warning => warning.code === 'TARGET_MARGIN_CAPPED') && <p className="cost-card-note">계산에 적용된 목표 매출총이익률: {costAmount(result.applied_target_margin_rate * 100)}%</p>}
    <CostWarnings warnings={result.warnings} />
    <CostCalculationFlow result={result} />
    <fieldset className="cost-strategies" disabled={saveState.status === 'loading'}><legend>판매가 전략</legend>
      {result.strategies.map(item => <label key={item.strategy}><input type="radio" name="cost-strategy" value={item.strategy} checked={strategy === item.strategy} onChange={() => setStrategy(item.strategy)} />
        <span>{strategyLabels[item.strategy]}</span><strong>{costAmount(item.price_krw)}원</strong></label>)}
      <label><input type="radio" name="cost-strategy" value="custom" checked={strategy === 'custom'} onChange={() => setStrategy('custom')} /><span>직접 입력</span></label>
      {strategy === 'custom' && <label className="cost-field">직접 고른 판매가 (원 / GPU 1장 / 1시간)<GroupedNumberInput onWheel={event => event.currentTarget.blur()} min="0.01" step="0.01" value={customPrice} onChange={setCustomPrice} /></label>}
    </fieldset>
    <CostMarketPosition result={result} input={input} strategy={strategy} customPrice={customPrice} />
    <div className="cost-save-row"><label className="cost-field">기록 이름<input type="text" maxLength={100} value={label} onChange={event => setLabel(event.target.value)} placeholder="선택 입력" disabled={saveState.status === 'loading'} /></label>
      <button type="button" onClick={onSave} disabled={saveDisabled || saveState.status === 'loading'}>{saveState.status === 'loading' ? '저장 중…' : '기록 저장'}</button></div>
    {saveHint && <p className="cost-card-note">{saveHint}</p>}
    {saveState.status === 'error' && <p className="cost-field-error" role="alert">{saveState.message}</p>}
    {saveState.status === 'success' && <p role="status">기록을 저장했어요.</p>}
  </div>;
}
