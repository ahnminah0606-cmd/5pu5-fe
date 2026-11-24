// 사용자가 요청한 비교 시연 전용 데이터. 실제 API 이력이나 저장 데이터에는 섞지 않는다.
import { historyPeriodStart, utcWeekStart } from './historyPeriod.js';
export const demoComparisonSnapshot = '2026-11-08';
const week = 7 * 86400000;

export function demoComparisonHistories(targets, currentOffers, months) {
  const snapshot = Date.parse(`${demoComparisonSnapshot}T00:00:00Z`);
  const lastWeek = utcWeekStart(snapshot);
  const firstWeek = utcWeekStart(historyPeriodStart(snapshot, 12));
  const cutoff = utcWeekStart(historyPeriodStart(snapshot, months));
  const count = Math.round((lastWeek - firstWeek) / week);
  return targets.map(target => {
    const offer = currentOffers.find(item => item.model === target.model && item.offeringId === target.offeringId);
    let seed = 0;
    for (const letter of `${target.model}:${target.offeringId}`) seed = (seed * 31 + letter.charCodeAt(0)) >>> 0;
    const phase = seed % 628 / 100;
    const wave = index => Math.sin(index * .85 + phase) * .035 + Math.sin(index * .3 + phase) * .02;
    const rows = !offer || offer.key === 'CUSTOM' || !Number.isFinite(offer.price) ? [] : Array.from({ length: count + 1 }, (_, index) => {
      const time = firstWeek + index * week;
      const price = Math.max(0, Math.round(offer.price * (1 + wave(index) - wave(count) + .04 * (index / count - 1)) * 10000) / 10000);
      return { date: new Date(time).toISOString().slice(0, 10), billing_type: offer.key, reservation_months: offer.contractMonths,
        min_price: price, median_price: price, max_price: price, provider_count: 1, offering_count: 1 };
    }).filter(row => Date.parse(`${row.date}T00:00:00Z`) >= cutoff);
    return { model: target.model, offeringId: target.offeringId, status: 'success', data: { rows, snapshotDate: rows.length ? demoComparisonSnapshot : null } };
  });
}
