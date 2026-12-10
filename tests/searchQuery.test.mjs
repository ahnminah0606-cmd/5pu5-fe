import test from 'node:test';
import assert from 'node:assert/strict';
import {searchModelInText, resolveSearchInput} from '../src/utils/searchQuery.js';
const models=['B300','GB300 NVL72','VR200 NVL72','GB200 NVL72','H100','H200'];
test('GB300/GB200 자연어 검색은 긴 모델명 우선이고 B300 결과가 섞이지 않는다',()=>{
  assert.equal(searchModelInText('GB300 NVL72 가격 알려줘',models),'GB300 NVL72');
  assert.equal(searchModelInText('gb300은 얼마야?',models),'GB300 NVL72');
  assert.equal(searchModelInText('GB200 비교',models),'GB200 NVL72');
});
test('모델 없는 질문과 다른 모델은 B300으로 가정하지 않는다',()=>{
  assert.equal(searchModelInText('GPU 계약은 어떻게 비교해?',models),null);
  assert.equal(searchModelInText('H1000 가격',models),null);
  assert.equal(searchModelInText('h200 가격',models),'H200');
});

test('검색 결과 입력은 모델명과 질문을 구분하고 질문 원문을 보존한다', () => {
  assert.deepEqual(resolveSearchInput('B300', models), {model:'B300', question:''});
  assert.deepEqual(resolveSearchInput('B300 이거 시장가격', models), {model:null, question:'B300 이거 시장가격'});
  assert.deepEqual(resolveSearchInput('어떤 GPU가 저렴해?', models), {model:null, question:'어떤 GPU가 저렴해?'});
  assert.equal(resolveSearchInput('  ', models), null);
});
