const koreanTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

// 날짜만 주어진 출처에 시각을 만들지 않고, 시각은 명시된 시간대로 해석한다.
export function agentSourceTime(value) {
  if (typeof value !== 'string') return null;
  const iso = value.trim();
  const day = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const calendar = new Date(`${day}T00:00:00Z`);
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== day) return null;
  if (iso === day) return { dateTime: iso, label: day.replaceAll('-', '.') };
  // 시간대 없는 값은 사용자 컴퓨터의 지역을 가정해 변환하지 않는다.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(iso)) return null;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = Object.fromEntries(koreanTime.formatToParts(date).map(({ type, value: part }) => [type, part]));
  return { dateTime: iso, label: `${parts.year}.${parts.month}.${parts.day} ${parts.hour}:${parts.minute} (한국 시간)` };
}
