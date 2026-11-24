# 원가 화면 글꼴과 문구

2026-11-24 / `codex/ui-evolution`

원가 화면에만 SUIT Variable을 적용한다. 가격 화면·상단 GPU 메뉴·Agent의 기존 글꼴은 바꾸지 않는다. 기존 body의 Pretendard는 폰트 이름만 지정돼 있었으므로 원가 화면은 실제 WOFF2 파일을 포함한다.

- 제목: 30px, 600. 모바일 28px.
- 구역 제목: 18px, 600. 모바일 17px.
- 항목명: 14px, 500. 입력값: 16px, 400.
- 버튼: 14px. 보조 설명: 13px.
- 월 합계: 24px, 600. 결과 금액: 28~36px, 600.
- 금액은 tabular-nums를 사용하고 과한 음수 자간을 줄인다.

파란색은 엑셀 불러오기·금액·텍스트 링크에만 사용한다. 제목과 구역 테두리는 중립색이다. 점선 업로드 박스와 별도 시장 가격 카드, 반복 안내를 정리하고 핵심 입력과 합계를 남겼다. 결과 예시의 비계산 결과 안내, 실제 API 미연결 상태, 파일 브라우저 처리·오류·검토 안내는 유지한다. 파일 읽기 및 계산 동작은 변경하지 않는다.

## 폰트 출처

- [SUIT 공식 저장소](https://github.com/sun-typeface/SUIT)
- 원본: `fonts/variable/woff2/SUIT-Variable.woff2`
- 로컬: `public/assets/fonts/SUIT-Variable.woff2`
- 라이선스: SIL Open Font License 1.1, `public/assets/fonts/SUIT-LICENSE.txt`에 원문 포함
- 파일을 변형하지 않고 배포하며 외부 폰트 CDN에 의존하지 않는다.
