// # 2026-11-16 | 원래 상품명은 유지하고 이름이 없으면 모델과 GPU 수량으로 구분
export function offeringName(name, model, gpuCount) {
  if (typeof name === 'string' && name.trim()) return name;
  return Number.isInteger(gpuCount) && gpuCount > 0 ? `${model} · ${gpuCount} GPU` : model;
}
