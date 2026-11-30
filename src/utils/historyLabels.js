// # 2026-11-16 | 가격·점·축은 그대로 두고 겹치는 극값 라벨만 세로로 이동
const textWidth = text => Array.from(text).reduce((width, char) => width + (/[^\x00-\x7f]/.test(char) ? 11 : 6), 0);
export function historyLabelPositions(labels, { scale = 1, bottom = 292 } = {}) {
  const placed = [];
  return new Map(labels.map(label => {
    const width = textWidth(label.text) * scale;
    const left = label.anchor === 'end' ? label.x - width : label.anchor === 'start' ? label.x : label.x - width / 2;
    const overlaps = y => placed.some(item => left < item.right + 6 && left + width + 6 > item.left && Math.abs(y - item.y) < 16 * scale);
    let y = label.y;
    for (const offset of [0, -16, 16, -32, 32, -48, 48, -64, 64, -80, 80]) {
      const candidate = Math.max(12 * scale, Math.min(bottom, label.y + offset * scale));
      if (!overlaps(candidate)) { y = candidate; break; }
    }
    placed.push({ left, right: left + width, y });
    return [label.id, y];
  }));
}
