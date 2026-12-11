import { useId } from 'react';
import CostWarnings from './CostWarnings.jsx';
import GroupedNumberInput from './GroupedNumberInput.jsx';
import CostCalculationFlow from './CostCalculationFlow.jsx';
import CostMarketPosition from './CostMarketPosition.jsx';
import { costAmount } from '../utils/costFormat.js';
export { costAmount } from '../utils/costFormat.js';
export const strategyLabels = { aggressive: '공격형', balanced: '균형형', premium: '프리미엄', custom: '직접 입력' };
export default function CostCalculationResult({ result, input, label = '', setLabel, strategy, setStrategy, customPrice = '', setCustomPrice,
  patchState = {status:'idle',errors:{}}, onLabelCommit, onPriceCommit }) {
  const id = useId();
  const errors = patchState.errors || {};
  const commitOnEnter = event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.blur(); } };
  return <div className="cost-live-result">
    <div className="cost-result-values"><div><span>시간당 원가</span><strong>{costAmount(result.cost_per_gpu_hour_krw)}<small>원</small></strong></div>
      <div><span>최저 판매가 (목표 이익률 유지)</span><strong>{costAmount(result.recommended_price_krw)}<small>원</small></strong></div></div>
    <p className="cost-result-unit">KRW / GPU 1장 / 1시간</p>
    {result.applied_target_margin_rate !== input.target_margin_rate && !result.warnings?.some(warning => warning.code === 'TARGET_MARGIN_CAPPED') && <p className="cost-card-note">계산에 적용된 목표 매출총이익률: {costAmount(result.applied_target_margin_rate * 100)}%</p>}
    <CostWarnings warnings={result.warnings} />
    <fieldset className="cost-strategies"><legend>판매가 전략</legend>
      {result.strategies.map(item => <label key={item.strategy}><input type="radio" name="cost-strategy" value={item.strategy} checked={strategy === item.strategy} onChange={() => setStrategy(item.strategy)} />
        <span>{strategyLabels[item.strategy]}</span><strong>{costAmount(item.price_krw)}원</strong></label>)}
      <label><input type="radio" name="cost-strategy" value="custom" checked={strategy === 'custom'} onChange={() => setStrategy('custom')} /><span>직접 입력</span></label>
      {strategy === 'custom' && <label className="cost-field">직접 고른 판매가 (원 / GPU 1장 / 1시간)<GroupedNumberInput onWheel={event => event.currentTarget.blur()} min="0.01" step="0.01" value={customPrice} onChange={setCustomPrice}
        onBlur={onPriceCommit} onKeyDown={commitOnEnter} aria-invalid={errors.customPrice ? true : undefined} aria-describedby={errors.customPrice ? `${id}-price-error` : undefined} />
        {errors.customPrice && <small id={`${id}-price-error`} className="cost-field-error" role="alert">{errors.customPrice}</small>}</label>}
    </fieldset>
    {errors.strategy && <p className="cost-field-error" role="alert">{errors.strategy}</p>}
    {strategy !== 'custom' && errors.customPrice && <p className="cost-field-error" role="alert">{errors.customPrice}</p>}
    <CostMarketPosition result={result} input={input} strategy={strategy} customPrice={customPrice} />
    <CostCalculationFlow result={result} />
    <div className="cost-record-name"><label className="cost-field">기록 이름<input type="text" maxLength={100} value={label} onChange={event => setLabel(event.target.value)} placeholder="자동 이름"
      onBlur={onLabelCommit} onKeyDown={commitOnEnter} aria-invalid={errors.label ? true : undefined} aria-describedby={errors.label ? `${id}-label-error` : undefined} />
      {errors.label && <small id={`${id}-label-error`} className="cost-field-error" role="alert">{errors.label}</small>}</label></div>
    <p className="cost-card-note">계산한 기록은 자동 저장됩니다. 전략·판매가·이름을 바꾸면 같은 기록에 반영됩니다.</p>
    {patchState.status === 'loading' && <p role="status">변경사항 반영 중…</p>}
    {patchState.message && <p className="cost-field-error" role="alert">{patchState.message}</p>}
  </div>;
}
