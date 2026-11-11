// # 2026-11-11 | PRICE-006 공통 목록 순서와 기본 목록 복원 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { GPU_MODELS, visibleGpuModels } from '../src/utils/gpuModels.js';
test('응답 순서 대신 FE 순서를 유지하고 B300 없으면 다음 모델이 첫 항목', () => {
  const result = visibleGpuModels([{ model_name: 'H200' }, { model_name: 'GB300 NVL72' }, { model_name: 'H100' }]);
  assert.deepEqual(result, ['GB300 NVL72', 'H100', 'H200']);
});
test('빈 목록·로딩·실패는 기존 6개 복원', () => {
  assert.deepEqual(visibleGpuModels([]), GPU_MODELS);
  assert.deepEqual(visibleGpuModels(null), GPU_MODELS);
});
