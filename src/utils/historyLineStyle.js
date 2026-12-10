// # 2026-11-24 | 실제 선과 커서 안내창의 범례가 동일한 실선·점선 규칙을 공유한다.
export function historyLineDash(line, date) {
  if (line.solidFrom && date) return date < line.solidFrom ? '3 5' : undefined;
  if (line.solid) return undefined;
  if (line.external) return '3 5';
  if (line.offer?.aggregate === 'provider' || line.key === 'ON_DEMAND') return undefined;
  return line.favorite && line.key === 'SPOT' ? '2 4' : '6 4';
}
