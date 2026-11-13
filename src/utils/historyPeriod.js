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
