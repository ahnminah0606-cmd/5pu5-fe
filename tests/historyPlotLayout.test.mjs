import test from 'node:test';
import assert from 'node:assert/strict';
import { historyPlotLayout } from '../src/utils/historyPlotLayout.js';

test('모바일 축 글씨는 실제 11px 유지, 날짜는 처음·중간·마지막만 표시', () => {
  for (const width of [214, 264, 284, 324, 414]) {
    const layout = historyPlotLayout(width, true, true);
    assert.equal(layout.fontScale * 11 * width / layout.viewWidth, 11);
    assert.deepEqual(layout.dateTicks, [0, 2, 4]);
    assert.equal(layout.plot.left + layout.plot.width, layout.viewWidth - 20);
    assert.equal(layout.viewHeight, 230);
    assert.ok(layout.plot.width > 0);
  }
});
test('나란히 놓인 좁은 차트도 기존 비율을 유지하면서 글자만 보정', () => {
  const layout = historyPlotLayout(550, false, true);
  assert.equal(layout.viewWidth, 760);
  assert.equal(layout.fontScale * 11 * 550 / layout.viewWidth, 11);
  assert.equal(layout.viewHeight, 230);
  assert.deepEqual(historyPlotLayout(760, false, true).priceTicks, [0, 1, 2, 3, 4]);
});

test('비교 그래프는 실제 가용 폭·높이에 맞춰 축과 선의 좌표를 함께 확장', () => {
  for (const [width, height] of [[790, 187], [820, 240], [620, 160]]) {
    const layout = historyPlotLayout(width, false, true, height);
    assert.equal(layout.viewWidth, width);
    assert.equal(layout.viewHeight, height);
    assert.equal(layout.fontScale, 1);
    assert.ok(layout.plot.height > 0);
    assert.ok(layout.plot.top + layout.plot.height < height - 20);
    assert.equal(layout.plot.left + layout.plot.width, width - 20);
  }
  assert.equal(historyPlotLayout(324, true, true, 187).viewHeight, 230);
  assert.equal(historyPlotLayout(790, false, true, NaN).viewHeight, 230);
});
