// # 2026-11-24 | 실제 API는 한국 날짜의 일별 관측. 기존 데모 주간 표본은 날짜를 바꾸지 않는다.
export function historyCadence(mode) {
  return mode === 'api'
    ? { interval: 'daily', timeZone: 'Asia/Seoul', label: '일별', dateLabel: '한국 날짜 기준' }
    : { interval: 'weekly', timeZone: 'UTC', label: '주간', dateLabel: 'UTC 기준' };
}

// 관측하지 않은 날짜·주를 선으로 이어 실제 관측이 있었던 것처럼 보이지 않게 한다.
export function historyPath(rows, x, y, interval = 'weekly') {
  const maxGap = (interval === 'daily' ? 1 : 8) * 86400000;
  return rows.map((row, index) => {
    const gap = index ? Date.parse(row.date) - Date.parse(rows[index - 1].date) : Infinity;
    return `${gap > maxGap ? 'M' : 'L'}${x(row.date)},${y(row.median_price)}`;
  }).join(' ');
}

// 관측점은 추가하지 않고, 떨어진 실제 관측 사이를 별도의 점선으로만 연결할 때 쓴다.
export function historyGaps(rows, interval = 'weekly') {
  const day = 86400000, maxGap = (interval === 'daily' ? 1 : 8) * day;
  const date = time => new Date(time).toISOString().slice(0,10);
  return rows.slice(1).flatMap((after,index) => {
    const before=rows[index], start=Date.parse(before.date), end=Date.parse(after.date);
    return end-start>maxGap && Number.isFinite(before.median_price) && Number.isFinite(after.median_price)
      ? [{ before,after,firstMissing:date(start+day),lastMissing:date(end-day) }] : [];
  });
}
