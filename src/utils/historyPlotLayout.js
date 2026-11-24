// # 2026-11-24 | 세로 배치에서는 실제 폭으로 그려 축 글씨가 함께 축소되지 않게 한다.
export function historyPlotLayout(width = 760, stacked = false, compact = false) {
  const measured = Number.isFinite(width) && width > 0 ? width : 760;
  const viewWidth = stacked ? Math.min(760, measured) : 760;
  const fontScale = Math.max(1, viewWidth / measured);
  return {
    viewWidth, viewHeight: compact ? 230 : 340, fontScale,
    plot: { left: 50, top: 24, width: viewWidth - 70, height: compact ? 140 : 250 },
    dateTicks: measured < 480 ? [0, 2, 4] : [0, 1, 2, 3, 4],
    priceTicks: measured < 360 ? [0, 2, 4] : [0, 1, 2, 3, 4],
  };
}
