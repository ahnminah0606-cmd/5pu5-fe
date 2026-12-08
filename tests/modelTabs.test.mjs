import test from 'node:test';
import assert from 'node:assert/strict';
import { GPU_MODELS } from '../src/utils/gpuModels.js';
import { closeModelTab, moveModelTab, normalizeModelTabs, readModelTabs } from '../src/utils/modelTabs.js';

test('저장값이 깨지거나 지원 모델이 바뀌어도 기본 B300과 유효한 선택만 보존한다',()=>{
  assert.deepEqual(readModelTabs('broken',GPU_MODELS),['B300']);
  assert.deepEqual(readModelTabs('{"model":"H100"}',GPU_MODELS),['B300']);
  assert.deepEqual(readModelTabs('["H100","unknown","H100"]',GPU_MODELS),['H100']);
  assert.deepEqual(normalizeModelTabs(['H100','B300'],GPU_MODELS),['H100','B300']);
  assert.deepEqual(normalizeModelTabs([],['H200']),['H200']);
});
test('기본 탭도 순서를 옮길 수 있으며 입력 배열을 변형하지 않는다',()=>{
  const tabs=['B300','H100','H200'];
  assert.deepEqual(moveModelTab(tabs,'B300','H200',true),['H100','H200','B300']);
  assert.deepEqual(tabs,['B300','H100','H200']);
  assert.deepEqual(moveModelTab(tabs,'H200','B300'),['H200','B300','H100']);
  assert.deepEqual(moveModelTab(tabs,'unknown','B300'),tabs);
});
test('선택한 모델을 닫으면 인접 모델을 선택하고 마지막 하나는 남긴다',()=>{
  const tabs=['H100','B300','H200'];
  assert.deepEqual(closeModelTab(tabs,'B300','B300',GPU_MODELS),{tabs:['H100','H200'],selected:'H100'});
  assert.deepEqual(closeModelTab(tabs,'H200','H200',GPU_MODELS),{tabs:['H100','B300'],selected:'B300'});
  assert.deepEqual(closeModelTab(tabs,'H100','H100',GPU_MODELS),{tabs:['B300','H200'],selected:'B300'});
  assert.deepEqual(closeModelTab(tabs,'H200','H100',GPU_MODELS),{tabs:['H100','B300'],selected:'H100'});
});

test('닫은 B300을 저장값에서 강제로 복구하지 않고 마지막 탭만 보호한다',()=>{assert.deepEqual(readModelTabs('["H100"]',GPU_MODELS),['H100']);assert.deepEqual(closeModelTab(['H100'],'H100','H100',GPU_MODELS),{tabs:['H100'],selected:'H100'});});
