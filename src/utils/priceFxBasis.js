// summary의 snapshot_date와 같은 시간대(기본 UTC)의 수집 회차만 연결한다.
// 요약에 포함된 원화 가격은 각 상품 수집 때 저장된 값이며 여기서 재환산하지 않는다.
export function priceFxBasis(snapshotDate, state) {
  const stored = '원화 금액은 각 상품을 수집할 때 저장한 가격입니다.';
  if (state.status === 'loading') return `${stored}\n환율 기준일을 불러오는 중이에요.`;
  if (state.status === 'error') return `${stored}\n환율 기준일을 불러오지 못했어요.`;
  const point = state.status === 'success' && snapshotDate
    ? state.data?.points?.find(row => row.date === snapshotDate) : null;
  if (!point) return `${stored}\n해당 수집일의 환율 기준일은 제공되지 않았어요.`;
  const basis = point.source === 'koreaexim' && point.base_date
    ? `최근 수집 환율 · ${point.base_date.replaceAll('-', '.')} 기준 · 한국수출입은행`
    : '최근 수집에 쓰인 환율의 은행 고시 기준일은 미제공입니다.';
  return [stored, basis, point.stale && '수집 당시 최신 고시 여부를 확인하지 못한 값입니다.',
    '상단의 최신 고시 환율과 다를 수 있어요.'].filter(Boolean).join('\n');
}
