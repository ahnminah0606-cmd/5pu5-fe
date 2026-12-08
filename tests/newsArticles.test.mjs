import test from 'node:test';
import assert from 'node:assert/strict';
import { isRecentNewsDate } from '../src/services/newsArticles.js';

const now = new Date('2026-12-08T06:00:00Z');

test('주요 기사는 오늘부터 최근 30일의 발행일만 허용한다', () => {
  assert.equal(isRecentNewsDate('2026-12-08', now), true);
  assert.equal(isRecentNewsDate('2026-12-01', now), true);
  assert.equal(isRecentNewsDate('2026-11-09', now), true);
  assert.equal(isRecentNewsDate('2026-11-08', now), false);
  assert.equal(isRecentNewsDate('2025-03-18', now), false);
  assert.equal(isRecentNewsDate('2026-12-09', now), false);
});

test('한국 날짜 기준으로 자정을 넘기며 잘못된 발행일은 제외한다', () => {
  const midnightKorea = new Date('2026-12-07T15:00:00Z');
  assert.equal(isRecentNewsDate('2026-12-08', midnightKorea), true);
  assert.equal(isRecentNewsDate('2026-12-08', new Date('2026-12-07T14:59:59Z')), false);
  for (const date of ['2026-02-30', '2026-13-01', '2026-12-01T00:00:00Z', '', null]) {
    assert.equal(isRecentNewsDate(date, now), false);
  }
});
