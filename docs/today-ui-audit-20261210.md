# 2026-12-10 FE 작업 누락 대조 및 복구

최신 확인 화면: http://127.0.0.1:3022/#dashboard
작업 폴더: `5pus-search-briefing` · 브랜치: `feat/search-ai-briefing-20261210`

## 확인 결과

코드 삭제가 아니라 별도 시안 브랜치를 이전 main에서 분리하면서 최신 수정이 한 화면에 합쳐지지 않은 상태였다. 상단바·홈 연출은 이미 최신 스냅샷과 같았고, 그래프 수정 7개 파일이 검색 브리핑 화면에 빠져 있어 이번에 추가했다. 원본 작업 폴더·기존 커밋은 그대로 보존한다.

| 오늘 작업 | 최종 확인 상태 |
| --- | --- |
| 뉴스 모델별 API 조회·더보기 | 기존 main 반영분 유지 |
| 로고 왼쪽 30px | 브라우저 실측 30px |
| 환율 왼쪽 위로 순환하는 시세 | 최신 원본과 동일, 가로 띠·재생 버튼 없음 |
| 겨울 눈덩이 수평 진입→오푸냥이 뿅 | 최신 search-arrival 원본과 파일 일치 |
| 홈 새로고침 비행 생략·뿅만 | settle 모드 연결 유지 |
| 윗눈·배경 강설·눈 놀이 | 기존 기능 유지, 삭제 요청한 검색바 낙하 효과는 없음 |
| 랜딩 1.4배 추가 속도·기본 폰트 SKIP | 최신 원본과 파일 일치, 박스·화살표 없음 |
| 검색 AI 브리핑·접기/추가 질문·푸른 입력창 | a38cef6 구현 보존, 브라우저에서 제품 검색과 데모 응답 확인 |
| 두 추이 흰 배경·좌우/상하 균형 | ffe7278 그래프 구현을 최신 검색 화면에 추가 |
| 11/24 전 점선·이후 실선·세로 기준선 | 그래프 구현 복구, 실제 DOM 기준일 및 분리 클립 확인 |
| 외부 집계 기본 꺼짐·출처 위치 | 그래프 최신 구현과 동일하게 복구 |

## 복구한 파일

`fix/market-chart-cleanup-20261210`의 ffe7278 기준 최종 파일을 사용했다. 대상 파일은 검색 브리핑 브랜치에서 수정되지 않은 기존 버전이었으며, 덮어쓰기 전에 원본을 상위 `output/today-ui-audit-20261210/before/`에 보관했다. 파일 목록과 SHA-256은 같은 폴더 `restored-files.json`에 있다.

- src/components/MarketPriceHistory.jsx
- src/components/OfferingComparisonHistory.jsx
- src/components/PriceHistoryPlot.jsx
- src/components/PriceHistoryTooltip.jsx
- src/components/market-history-clean.css
- src/utils/historyLineStyle.js
- tests/emptyHistoryPlot.test.mjs

## 검증과 범위

- 전체 Node 테스트 582개 통과, 실패 0개.
- Vite 빌드와 git diff --check 통과. 기존 큰 청크 경고만 유지.
- Chrome 3022에서 헤더 시세·로고, B300 검색 AI 브리핑, 가격 화면 이동, 두 plot의 흰 배경과 11/24 기준선을 함께 확인했다.
- 가격·뉴스는 기존 운영 공개 API 프록시를 사용했다. AI는 화면에 표시된 데모 응답이며 실제 AI 응답 품질 검증이 아니다.
- 사용자가 제거한 홈 3D 캐릭터·검색바 눈 낙하·가로 시세 띠·재생 버튼·SKIP 박스/화살표는 복구하지 않는다.
- 커밋·푸시·PR·main 병합·운영 배포를 하지 않았다. 찐사이트는 변경하지 않는다.
