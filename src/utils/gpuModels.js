// # 2026-11-11 | PRICE-006 표시 순서와 빈 응답·오류 시 공통 기본 목록
export const GPU_MODELS = ['B300', 'GB300 NVL72', 'VR200 NVL72', 'GB200 NVL72', 'H100', 'H200'];
export function visibleGpuModels(response) {
  if (!response?.length) return GPU_MODELS;
  const names = new Set(response.map(row => row.model_name));
  const models = GPU_MODELS.filter(name => names.has(name));
  return models.length ? models : GPU_MODELS;
}
