// # 2026-11-13 | 부분 성공과 마지막 성공 구분, null 미수집 및 UTC 시각 보존
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCollectionStatus, collectionStatusLabel, collectionTime } from '../src/utils/collectionStatus.js';
const data = { last_success_at: '2026-11-09T00:04:58Z', last_run_at: '2026-11-10T00:05:12Z', last_run_status: 'PARTIAL', daily: [{ date: '2026-11-10', run_count: 1, success: 0, warnings: 1, failed: 0 }], sources: [{ source_id: 's', source_name: 'Source', last_run_at: null, status: null }] };
test('PARTIAL을 성공으로 바꾸거나 마지막 시도로 성공 시각을 덮어쓰지 않음', () => {
 const result = normalizeCollectionStatus(data);
 assert.equal(result.last_success_at, data.last_success_at);
 assert.equal(result.last_run_status, 'PARTIAL');
 assert.equal(result.daily[0].success, 0);
 assert.equal(collectionStatusLabel('PARTIAL'), '부분 성공');
 assert.equal(collectionTime('2026-11-10T09:05:00+09:00'), '2026-11-10 00:05 UTC');
});
test('이력 없음과 알 수 없는 수집기 상태를 성공으로 추정하지 않음', () => {
 const result = normalizeCollectionStatus({ last_success_at: null, last_run_at: null, last_run_status: null, daily: [], sources: [] });
 assert.equal(result.last_success_at, null);
 assert.equal(collectionTime(null), '수집 이력 없음');
 assert.equal(collectionStatusLabel('UNEXPECTED'), '상태 확인 필요');
});
test('잘못된 시각과 음수 집계는 오류', () => {
 assert.throws(() => normalizeCollectionStatus({ ...data, last_run_at: 'invalid' }));
 assert.throws(() => normalizeCollectionStatus({ ...data, daily: [{ ...data.daily[0], success: -1 }] }));
});
// # 2026-11-16 | v0.2: 파일 적재는 정상 성공 집계. 원본 status와 성공 시각·횟수를 유지
 test('ARCHIVE_IMPORTED를 파일 적재로 표시하고 서버 성공 집계를 그대로 보존', () => {
  const imported = { ...data, last_run_status: 'ARCHIVE_IMPORTED', last_success_at: data.last_run_at,
    daily: [{ date: '2026-11-10', run_count: 1, success: 1, warnings: 0, failed: 0 }],
    sources: [{ ...data.sources[0], status: 'ARCHIVE_IMPORTED' }] };
  const result = normalizeCollectionStatus(imported);
  assert.equal(collectionStatusLabel(result.last_run_status), '파일 적재');
  assert.equal(result.last_run_status, 'ARCHIVE_IMPORTED');
  assert.equal(result.last_success_at, data.last_run_at);
  assert.equal(result.daily[0].success, 1);
  assert.equal(collectionStatusLabel(result.sources[0].status), '파일 적재');
});
test('실제 가격 저장 시각·소수 초·no_new_data를 보존하며 실행 성공 시각과 혼동하지 않는다', () => {
  const actual = normalizeCollectionStatus({ ...data, last_data_at: '2026-11-08T01:30:00.123456Z', daily: [{ ...data.daily[0], success: 3, no_new_data: 2 }] });
  assert.equal(actual.last_data_at, '2026-11-08T01:30:00.123456Z');
  assert.equal(actual.last_success_at, data.last_success_at); assert.equal(actual.daily[0].success, 3); assert.equal(actual.daily[0].no_new_data, 2);
  assert.equal(normalizeCollectionStatus(data).last_data_at, null);
  assert.throws(() => normalizeCollectionStatus({ ...data, last_data_at: 'invalid' }));
  assert.throws(() => normalizeCollectionStatus({ ...data, daily: [{ ...data.daily[0], no_new_data: 1 }] }));
});
