// # 2026-11-17 | 비교값 결측·이전 0원과 실제 동일 가격을 구분. 단위 환산은 하지 않음
const amountLabel = value => value !== 0 && Math.abs(value) < .01 ? '<0.01' : Math.abs(value).toFixed(2);
export default function SummaryPriceChange({ change, preview = false }) {
  if (!change) return <span className="summary-price-change" title="같은 조건의 전일 비교 데이터가 없습니다." aria-label="전일 가격 비교 데이터 없음">—</span>;
  const symbol = { up: '▲', down: '▼', same: '—' }[change.direction];
  const label = { up: '상승', down: '하락', same: '동일' }[change.direction];
  return <span className="summary-price-change" data-direction={change.direction}
    title={preview ? '시연용 예시 데이터의 전일 대비 값입니다.' : '같은 조건의 전일 대비 값입니다.'}
    aria-label={`${preview ? '예시 데이터, ' : ''}전일 대비 ${label}, ${amountLabel(change.amount)}달러${change.percent === null ? ', 이전 가격 0원으로 변동률 계산 불가' : `, ${amountLabel(change.percent)}퍼센트`}`}>
    {change.direction === 'same' ? '— 변동 없음' : <>{symbol} {amountLabel(change.amount)}{change.percent !== null && ` (${amountLabel(change.percent)}%)`}</>}
  </span>;
}
