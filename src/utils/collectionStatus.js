// # 2026-11-13 | OPS-002 UTC 날짜·집계·미수집 null을 보존. PARTIAL을 성공으로 추정하지 않음
export function normalizeCollectionStatus(data) {
  const timestamp = value => value === null || (typeof value === 'string' && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value)));
  const status = value => value === null || typeof value === 'string';
  const count = value => Number.isInteger(value) && value >= 0;
  const text = value => typeof value === 'string' && value.trim();
  if (!data || !timestamp(data.last_success_at) || !timestamp(data.last_run_at) || !timestamp(data.last_data_at ?? null) || !status(data.last_run_status)
    || !Array.isArray(data.daily) || !Array.isArray(data.sources)
    || !data.daily.every(row => row && /^\d{4}-\d{2}-\d{2}$/.test(row.date) && Number.isFinite(Date.parse(row.date))
      && ['run_count', 'success', 'failed', 'warnings'].every(key => count(row[key]))
      && (row.no_new_data == null || count(row.no_new_data) && row.no_new_data <= row.success))
    || !data.sources.every(row => row && text(row.source_id) && text(row.source_name) && timestamp(row.last_run_at) && status(row.status))) {
    throw new Error('수집 현황 데이터 형식을 확인할 수 없어요.');
  }
  return { ...data, last_data_at: data.last_data_at ?? null, daily: [...data.daily].sort((a, b) => b.date.localeCompare(a.date)) };
}
export function collectionStatusLabel(status) {
  return { SUCCESS: '성공', ARCHIVE_IMPORTED: '파일 적재', PARTIAL: '부분 성공', FAILED: '실패' }[status] || (status == null ? '수집 이력 없음' : '상태 확인 필요');
}
export function collectionTime(value) {
  return value === null ? '수집 이력 없음' : `${new Date(value).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}
