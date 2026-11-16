// # 2026-11-16 | 추천 노출 조건·보유 로고·상품명·단일 주차 라벨 겹침 회귀 방지
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { visibleSuggestions } from '../src/utils/agentSuggestions.js';
import { localProviderLogo } from '../src/utils/providerLogo.js';
import { providers } from '../src/services/providers.js';
import { offeringName } from '../src/utils/offeringName.js';
import { historyLabelPositions } from '../src/utils/historyLabels.js';

test('추천은 완료된 최신 메시지에만 표시하고 다음 질문·실패·중단에는 숨김', () => {
  const message = { id: 'last', status: 'completed', suggestedQuestions: ['B300 가격은?'] };
  assert.deepEqual(visibleSuggestions(message, 'last', false), message.suggestedQuestions);
  for (const status of ['streaming', 'failed', 'cancelled']) assert.deepEqual(visibleSuggestions({ ...message, status }, 'last', false), []);
  assert.deepEqual(visibleSuggestions(message, 'new', false), []);
  assert.deepEqual(visibleSuggestions(message, 'last', true), []);
});
test('39개 보유 로고는 존재하는 파일만 사용하고 모르는 ID·경로 조작은 이니셜 유지', () => {
  const paths = providers.map(item => item.logo).filter(Boolean);
  assert.equal(new Set(paths).size, 39);
  for (const path of paths) {
    const id = path.split('/').at(-1).replace('.png', '');
    assert.equal(localProviderLogo(id), path); assert.ok(existsSync(`public${path}`));
  }
  for (const id of ['unknown-vendor', '../secret', 'x?file=other', null]) assert.equal(localProviderLogo(id), null);
});
test('원래 상품명 유지, null 상품만 모델과 수량으로 구분', () => {
  assert.equal(offeringName('GPU-only', 'B300', 8), 'GPU-only');
  assert.equal(offeringName(null, 'B300', 1), 'B300 · 1 GPU');
  assert.equal(offeringName(null, 'B300', 8), 'B300 · 8 GPU');
  assert.equal(offeringName(null, 'B300', null), 'B300');
});
test('같은 주의 Spot/Reserved 라벨은 분리하되 점·가격 좌표는 변경하지 않음', () => {
  const labels = [{ id: 'spot', x: 717, y: 110, text: '최고·최저 $6.14', anchor: 'end' }, { id: 'reserved', x: 717, y: 106, text: '최고·최저 $6.32', anchor: 'end' }, { id: 'on-demand', x: 717, y: 30, text: '최고·최저 $9.25', anchor: 'end' }];
  const original = JSON.stringify(labels); const result = historyLabelPositions(labels);
  assert.ok(Math.abs(result.get('spot') - result.get('reserved')) >= 16);
  assert.equal(result.get('on-demand'), 30); assert.equal(JSON.stringify(labels), original);
  assert.ok([...result.values()].every(y => y >= 12 && y <= 292));
});
