// # 2026-11-13 | 표시 이름이 없으면 국가명 생성. 요청용 code는 변경하지 않음
export function regionLabel(code, label) {
  if (typeof label === 'string' && label.trim()) return label;
  try {
    return new Intl.DisplayNames(['ko'], { type: 'region', fallback: 'code' }).of(code.toUpperCase()) || code;
  } catch {
    // 지원하지 않는 코드·Intl 미지원 환경에서도 필터 사용 가능
    return code;
  }
}

// 2026-12-11 | 화면과 엑셀에서 사업자 국가 필터를 같은 이름으로 표시한다.
export function providerRegionLabel(code) {
  if (!code || code === 'all') return '전체 국가';
  if (code === 'KR') return '국내 (한국)';
  if (code === 'overseas') return '국외 (한국 제외)';
  return regionLabel(code);
}
