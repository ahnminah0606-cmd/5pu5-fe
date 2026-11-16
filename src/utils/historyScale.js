// # 2026-11-16 | 표시 여부와 별개로 같은 전체 표본으로 축 계산. 별 토글로 기존 선의 높이가 바뀌지 않음
export function historyScaleCeiling(rows, offers = []) {
  const values = [1, ...rows.map(row => row.median_price), ...offers.map(offer => offer.price)]
    .filter(value => Number.isFinite(value) && value >= 0);
  return Math.ceil(Math.max(...values) / 2) * 2;
}
