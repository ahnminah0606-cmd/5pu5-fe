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
