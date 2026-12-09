// # 2026-11-11 | 백엔드의 달력 개월 계산과 동일하게 월말을 보정하고 UTC 주간 경계를 보존
export function historyPeriodStart(end, months) {
  const reference = new Date(end);
  const target = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth() - months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(reference.getUTCDate(), lastDay));
  return target.getTime();
}

export function utcWeekStart(time) {
  const date = new Date(time);
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  date.setUTCHours(0, 0, 0, 0);
  return date.getTime();
}

// # 2026-11-16 | 상품마다 최신 관측일이 다르므로 각자의 snapshot_date로 기간을 자른다.
// 공통 축은 모든 조회 표본을 포함하며 별을 끄더라도 동일하다. 결측 주는 생성하지 않는다.
export function historyPlotWindow(series, snapshotDate, months, interval = 'weekly') {
  const timestamp = date => Date.parse(`${date}T00:00:00Z`);
  const dates = [snapshotDate, ...series.map(line => line.snapshotDate)].map(timestamp).filter(Number.isFinite);
  const allRows = series.flatMap(line => line.rows);
  const end = dates.length ? Math.max(...dates) : allRows.length ? Math.max(...allRows.map(row => timestamp(row.date))) : Date.now();
  const lines = series.map(line => {
    const lineEnd = Number.isFinite(timestamp(line.snapshotDate)) ? timestamp(line.snapshotDate) : end;
    const cutoff = historyPeriodStart(lineEnd, months);
    const boundary = (line.interval || interval) === 'daily' ? cutoff : utcWeekStart(cutoff);
    return { ...line, cutoff, rows: line.rows.filter(row => timestamp(row.date) >= boundary && timestamp(row.date) <= lineEnd) };
  });
  const rows = lines.flatMap(line => line.rows);
  const start = Math.min(historyPeriodStart(end, months), ...lines.filter(line => line.rows.length).map(line => line.cutoff), ...rows.map(row => timestamp(row.date)));
  return { lines, rows, start, end };
}
