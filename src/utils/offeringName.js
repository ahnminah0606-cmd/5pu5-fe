// # 2026-11-13 | 상품명이 없으면 선택 모델명만 표시. GPU 수량·메모리는 각 사양 열에서 표시
export function offeringName(name, model) {
  return typeof name === 'string' && name.trim() ? name : model;
}
