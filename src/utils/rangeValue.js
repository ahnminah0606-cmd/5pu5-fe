// # 2026-11-13 | PRICE-005 서버 소수점 경계는 그대로 유지. 조절한 값만 step에 맞추고 범위 안으로 제한
export function rangeValue(raw, min, max, step) {
  if (raw === '' || !Number.isFinite(Number(raw))) return null;
  const input = Number(raw);
  if (input <= min) return min;
  if (input >= max) return max;
  const snapped = Number((Math.round(input / step) * step).toFixed(10));
  return Math.max(min, Math.min(max, snapped));
}
