import test from 'node:test';
import assert from 'node:assert/strict';
import { agentPanelMaximum, clampAgentPanelWidth, draggedAgentPanelWidth } from '../src/utils/agentPanelWidth.js';
test('왼쪽으로 끌면 넓어지고 오른쪽으로 끌면 좁아지며 최소/최대를 넘지 않는다', () => {
  assert.equal(draggedAgentPanelWidth(360, 1000, 850, 1920), 510);
  assert.equal(draggedAgentPanelWidth(510, 850, 950, 1920), 410);
  assert.equal(draggedAgentPanelWidth(360, 1000, 0, 1920), 720);
  assert.equal(draggedAgentPanelWidth(360, 1000, 2000, 1920), 320);
});
test('창이 줄면 본문과 레일 공간에 맞춰 폭을 제한하고 잘못된 값은 기본값으로 복구한다', () => {
  assert.equal(agentPanelMaximum(1024), 504);
  assert.equal(clampAgentPanelWidth(720, 1024), 504);
  assert.equal(clampAgentPanelWidth(NaN, 1920), 360);
  assert.equal(clampAgentPanelWidth(720, 640), 560);
});
