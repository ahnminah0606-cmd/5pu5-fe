# 5PUS 프론트엔드 이어하기

작성일: 2026-11-20 / 사용자: 안민아

**가장 최근 비교 화면:** 아래 가격 비교도 위 차트와 같은 1:2 열·동일 높이로 배치했다. 왼쪽은 내부 스크롤하는 사업자 목록이고, 사업자 로고 왼쪽의 체크박스는 현재 표시된 그 사업자의 상품들을 임시 비교에 함께 넣거나 뺀다. 펼친 상품의 첫 열 별은 기존 localStorage 즐겨찾기다. 두 상태는 독립적이다. 오른쪽 `OfferingComparisonHistory`는 기존 PRICE-002 `offering_id` 조회·동시 요청 제한·취소·상품별 오류 격리를 재사용한다. 빈 프레임을 유지하고, 실제 이력이 없는 데모 상품은 현재가 점만 표시한다. 점/선 툴팁에 사업자 로고와 상품 정보가 나온다. 오른쪽 사이드의 둥근 연노란 별은 모든 모델의 저장 상품·최신 상세·내려간 상태를 보는 `FavoriteOfferingsPanel`을 연다. Agent와 즐겨찾기 패널은 하나씩 열린다. 달·Agent·별의 중심 간격은 60px이다. 상단바는 fixed이고 요약 배경은 전체 폭에서 위 회색→아래 흰색이다. 그래프 높이를 소폭 줄였다. BE의 `tz=Asia/Seoul` 제안은 확정/반영 안내 전이므로 아직 요청에 넣지 않고 UTC 계약을 유지한다. 아래의 오래된 ‘목록 즐겨찾기 필터·회사명 옆 별’ 설명보다 이 후속 변경을 우선한다.

**목차 정리:** 사용자 후속 요청으로 왼쪽/모바일 상단의 페이지 목차를 화면에서 제외했다. `App.jsx`의 목차 렌더링과 스크롤 감시를 제거하고, 본문은 한 열로 채운다. `SectionIndex.jsx` 파일과 이전 공통 스타일은 남아 있지만 현재 대시보드에는 연결하지 않는다.

**상단바 정렬:** 넓어진 본문의 좌우 기준을 상단 로고·GPU 탭에도 적용했다. 최대 본문 폭·기본 여백은 `price-chart-layout.css`의 공통 변수로 공유한다. 다크모드 버튼은 본문 끝선이 아니라 우측 Agent 레일 상단에 별도로 배치하며, 채팅을 열어도 상단바는 이동하지 않는다. 모델명 위의 ‘GPU 가격 대시보드 · 데모 데이터’ 안내는 사용자 요청으로 제거했다. 실제 가격·AI 모드 설정은 변경하지 않았다.

**상단 후속 조정:** 제품 탭은 필터까지의 이동 거리를 줄이려고 최대 752px 묶음으로 다시 모았고, 최대 780px 필터 박스를 그 아래에 정렬했다. 좁은 화면의 필터는 우측 레일을 침범하지 않도록 제한한다. 달·Agent 아이콘은 레일의 같은 세로 중심선을 사용한다. 모델·가격 요약 영역에는 회색에서 흰색으로 이어지는 그라데이션을 추가했고 다크모드에는 어두운 회색으로 대응한다.

**2026-11-20 화면 배치 후속 변경:** 현재 `codex/ui-evolution`의 모델·계약 헤더는 중앙값을 파란색 대표 가격으로, 최저·최고는 가격 범위로 표시한다. 기존 세 열 요약·순위 롤링·전일 변동·이용요금 계산기는 화면에서 제외했으며 관련 컴포넌트 코드는 남아 있다. 요약 아래에는 `PriceDistribution`(PRICE-003 상품 단가 분포)과 `MarketPriceHistory`를 약 1:2로 나란히 배치한다. 본문 좌우 여백을 줄였고 가용 본문 폭이 880px 이하이면 세로로 쌓는다. `price-chart-layout.css`는 공통·Agent 스타일 다음에 적용한다. 분포 막대는 비교 목록의 가격 범위를 선택하며 해제할 수 있다. PRICE-001 집계값은 재계산하지 않는다. 본문 그래프는 압축된 SVG 좌표계를 사용하고 포인터·축·클립도 같은 좌표를 따른다. 아래 9절의 세 열·순위·계산기 설명은 이전 화면 기록이며 이 후속 변경이 우선한다. 공개 사이트 반영은 별도의 배포 결과로 확인한다.

**같은 날 후속 변경:** 사용자가 브랜치를 추가 요청하여 현재 작업은 `codex/ui-evolution`으로 전환했다. 하단 Agent 버튼을 오른쪽 원형 마스코트 세로 탭으로 교체했고, 상단바와 같은 배경으로 연결했다. 채팅을 열어도 상단바는 고정되고 1024px 이상에서는 본문이 패널 자리를 확보한다. 1440px 이상에서는 기존 본문 752px 너비를 유지한다. 모바일 600px 이하는 기존 전체화면 채팅을 유지한다. 601~1023px에서는 본문을 지나치게 좁히지 않도록 패널을 겹쳐 표시한다. 전송·SSE 계약은 변경하지 않았으며 이 UI의 푸시·공개 배포 여부는 실제 Git 상태와 배포 결과로 확인한다. 아래 Git 표와 프롬프트의 개편 브랜치는 최초 인수인계 기준이므로, 이어서 작업할 때 이 후속 변경과 실제 Git 상태를 먼저 확인한다.

> 집의 VSCode에서 GPT/Codex에게 이 문서와 저장소 루트의 `AGENTS.md`를 읽게 한다. 이 문서는 실제 로컬 파일과 Git 상태를 확인해 작성한 인수인계 자료다. GitHub 최신 상태·현재 서버 가동·공개 배포를 이번에 새로 검증한 결과는 아니다. 코드와 이 문서가 다르면 차이를 확인하고 코드·최신 사용자 지시를 우선한다.

## 1. 가장 먼저 지킬 범위

- **프론트엔드만 작업한다.** 백엔드·AI의 코드, `.env`, DB, Docker 설정을 수정하지 않는다.
- FE가 처리할 요청·응답 변환·상태 표시·SSE·UX는 작업하되, 새 서버 기능·통계 기준·데이터 수집·AI 생성 로직이 필요하면 담당 팀에 요청할 내용을 정리한다.
- 브랜드 표기는 **5PUS**. GitHub 조직은 **5PU5**이므로 저장소 URL을 브랜드 이름에 맞춰 바꾸지 않는다.
- **main·dev·fav 보존**. 새 UX는 별도 브랜치에서 진행한다. 요청 없이 보호 대상에 병합·푸시하지 않는다.
- 공개 사이트는 **가격·AI 데모 모드 유지**. 로컬 실연동과 공개 배포는 별도다.
- 채용공고·자기소개서·노션 자동화 이야기는 다른 작업에서 이어가기로 했다. 이 프론트 작업에 섞지 않는다.

## 2. 현재 저장소와 브랜치

### 이 컴퓨터에서 확인한 위치

| 위치 | 용도 / 확인한 상태 |
| --- | --- |
| `5pu5-fe/` | 현재 UI 작업 `codex/ui-evolution`. 출발점 `codex/price-daily-change-preview` |
| `5pu5-fe-redesign/` | 같은 Git 저장소의 별도 worktree. `codex/dashboard-workspace-redesign` |
| `sites/5pu5-team-preview/` | 별도 사이트 작업 폴더. 주 FE 저장소와 혼동하지 않는다 |
| `5pus-backend/` | BE 팀 코드. FE 작업에서 수정 금지 |
| `5pus-ai/` | AI 팀 코드. FE 작업에서 수정 금지 |

상위 작업 폴더는 `/Users/minah/Documents/ChatGPT/SKALA최종`이다. 집에서는 경로가 달라도 된다.

### 확인 시점의 Git 기준점

| 브랜치 | 확인한 커밋 | 용도 |
| --- | --- | --- |
| `codex/price-daily-change-preview` | `db4885d` | 현재 기능이 반영된 기존 FE, `team/codex/price-daily-change-preview` 추적 |
| `codex/dashboard-workspace-redesign` | `db4885d` | 새 통합 UX 준비용. 별도 worktree에 체크아웃됨 |
| `fav` | `3763da4` | 즐겨찾기 개발 기준. 그대로 보존 |
| `dev` | `24a35d3` | 이전 API 연동 기준. 그대로 보존 |
| `main` | `fd0ab25` | 로컬 main 기준. 팀 원격 main의 최신 커밋이라는 뜻은 아님 |

`db4885d` 메시지: `fix: align dashboard with live price responses` (2026-11-17).

이 문서 작성 직전 두 FE 작업 폴더 모두 미커밋 변경이 없었다. 이 인수인계 문서와 `AGENTS.md`는 이후 `codex/ui-evolution` 작업과 함께 버전 관리 대상으로 추가했다. 실제 원격 반영 여부는 Git 상태로 확인한다.

기존 컴퓨터의 원격은 다음과 같다.

- `team`: `https://github.com/5PU5/frontend.git` — 팀 저장소
- `origin`: `https://github.com/ahnminah0606-cmd/5pu5-fe.git` — 개인 저장소

새 UX 브랜치는 로컬에만 준비되어 있고, 확인한 원격 추적 목록에는 없었다. 집에서 이미 원격에 있는 브랜치라고 가정하지 말고 확인한다. 아직 통합 화면 구현·새 사이트 이전은 완료하지 않았다.

## 3. 집 컴퓨터에서 시작하는 방법

### 코드가 없는 경우

팀 저장소 접근 권한이 있는 GitHub 계정으로 받는다. 오른쪽 Agent 패널까지 포함한 작업 기준은 `codex/ui-evolution`이다. `main` 대신 아래 브랜치를 받는다.

```sh
git clone --branch codex/ui-evolution https://github.com/5PU5/frontend.git frontend
cd frontend
git status --short --branch
git remote -v
git branch --all
```

원격 브랜치가 달라졌거나 없으면 임의로 main을 작업 기준으로 바꾸지 말고 실제 원격 상태를 확인한다.

이 문서와 `AGENTS.md`가 아직 GitHub에 없으면 함께 전달받아 아래 위치에 복사한다.

```text
frontend/
├── AGENTS.md
├── package.json
├── src/
└── docs/
    └── FRONTEND_HANDOFF.md
```

기존 프로젝트가 있으면 새 clone을 중복 만들기 전에 경로·원격·현재 브랜치·사용자 미커밋 작업부터 확인한다. 강제 초기화나 무조건적인 pull을 하지 않는다.

### 새 통합 UX 작업을 시작할 경우

원격에 개편 브랜치가 있으면 해당 브랜치를 사용한다. 없다면 사용자가 개편 작업을 요청했을 때 `codex/price-daily-change-preview`의 확인한 최신 코드를 기준으로 `codex/dashboard-workspace-redesign`을 만든다. 이 컴퓨터에서는 이미 별도 worktree에 있으므로 같은 브랜치를 중복 체크아웃하지 않는다.

기존 화면 조정과 새 통합 UX 개편을 섞지 말고 이번 요청이 어느 쪽인지 대화 맥락과 실제 파일로 판단한다.

### 실행

Node.js 20.19 이상 또는 22.12 이상이 필요하다. `package-lock.json`이 있으므로 처음에는 다음 순서로 실행한다.

```sh
npm ci
npm run dev
```

개발 주소: `http://127.0.0.1:3000/`

- 개발 서버는 3000번 포트를 사용하며, 이미 사용 중이면 다른 포트로 자동 변경하지 않는다. 기존 프로세스를 확인하고 사용자 작업을 임의 종료하지 않는다.
- `.vscode/tasks.json`에 폴더를 열 때 개발 서버를 실행하는 작업이 있다. VSCode의 작업 허용·신뢰 설정에 따라 최초 허용이 필요할 수 있다. 자동 실행이 안 되면 위 명령으로 실행한다.
- PC를 끄면 로컬 개발 서버도 꺼진다. `127.0.0.1`은 집 컴퓨터 자신의 주소이며 공개 사이트 주소가 아니다.

## 4. 데모와 실제 API 설정

FE의 `.env.local`은 Git에 포함하지 않는다. 집에서는 예시를 참고해 새로 만든다. 비밀번호·DB URL·서버 API 키는 FE에 필요하지 않다.

### 화면 수정부터 할 때: 데모

```dotenv
VITE_PRICE_DATA_MODE=demo
VITE_AGENT_MODE=demo
VITE_AGENT_ENDPOINT=
```

### 로컬 BE·AI를 실제 연결할 때

```dotenv
VITE_PRICE_DATA_MODE=api
VITE_PRICE_API_BASE_URL=/price-api/api/v1/prices
VITE_PRICE_PROXY_TARGET=http://127.0.0.1:8080
VITE_AGENT_MODE=api
VITE_AGENT_ENDPOINT=/ai-api/api/v1/chat/stream
```

- 위 8080은 예시이자 Vite 기본 BE 대상이다. **현재 이 컴퓨터의 FE 설정은 8082를 가리킨다.** 집에서도 8082라고 가정하지 말고, 담당 팀이 실행한 실제 BE 포트에 FE 프록시 대상만 맞춘다.
- `/price-api`는 FE 개발 서버가 제거한 뒤 BE로 중계한다. AI `/ai-api` 프록시 대상은 현재 `vite.config.js`의 로컬 8000이다.
- 설정 변경 후 개발 서버를 다시 시작한다. API 모드에서 오류가 나면 오류로 보여 주며 데모로 조용히 대체하지 않는다.
- 가격과 AI는 모드가 독립적이다. 가격만 실연동하면서 AI는 데모로 둘 수도 있다.
- Vite 개발 프록시는 정적 배포에서 작동하지 않는다. 공개 환경에는 HTTPS API 또는 별도 배포 프록시가 필요하다.
- `.env.local`이 없으면 가격은 기본 데모이며, Agent는 명시적 모드 또는 endpoint 유무로 선택된다.

## 5. 화면과 주요 코드 위치

React 19 + Vite 7, JavaScript/JSX 프로젝트다. 현재 주 FE는 TypeScript·Next.js·Ant Design 앱이 아니다. 다른 압축해제 프로젝트와 혼동하지 않는다.

| 파일 | 역할 |
| --- | --- |
| `src/App.jsx` | 모델, 필터, 요약·추이·목록·채팅 연결 |
| `src/styles.css`, `src/components/landing.css` | 공통 스타일과 반응형 배치 |
| `src/components/GpuNavigation.jsx`, `SectionIndex.jsx` | GPU 모델 탭, 섹션 탐색 |
| `src/components/PriceSummary.jsx` | 최저·중앙·최고가와 숫자 애니메이션 |
| `src/components/SummaryProviderTicker.jsx` | 가격순 사업자 최대 3곳, 4초마다 전환 |
| `src/components/SummaryPriceChange.jsx` | 상승·하락·동일 또는 비교값 없음 |
| `src/services/summaryPreview.js` | 요약 UI용 데모 전일 값·사업자 순위 |
| `src/components/CostCalculator.jsx` | 최저 단가 × 사용 시간의 예상 이용요금 |
| `src/components/GpuFilterPanel.jsx`, `RangeFilter.jsx`, `FilterSelect.jsx` | 필터와 범위·선택 UI |
| `src/utils/filterMetadata.js`, `contractTerms.js` | 서버 선택지·범위·약정 처리 |
| `src/services/priceApi.js`, `apiResponse.js` | API 경로, 쿼리, 응답 검증, 화면 형식 변환 |
| `src/hooks/usePriceData.js` | 로딩·오류·재시도·요청 취소 |
| `src/components/ProviderList.jsx`, `ProviderDetails.jsx` | 사업자 순위, 상품 구성, 상품 상세 |
| `src/components/ProviderLogo.jsx`, `StockIndicator.jsx` | 로고 대체, 재고 표시 |
| `src/components/MarketPriceHistory.jsx`, `PriceHistoryPlot.jsx` | 시장·상품 가격 추이와 선·점 애니메이션 |
| `src/hooks/useFavoriteOfferings.js`, `useFavoriteDetails.js`, `useFavoriteHistory.js` | 상품 즐겨찾기 저장·목록 상태·개별 추이 |
| `src/components/RemovedFavoriteOfferings.jsx` | 목록에서 내려간 저장 상품 |
| `src/components/PriceHistoryTooltip.jsx`, `src/utils/history*.js` | 그래프 툴팁·기간·축·라벨 처리 |
| `src/components/AgentChat.jsx`, `AgentSuggestions.jsx` | 채팅 UI·추천 질문 |
| `src/hooks/useAgentChat.js`, `src/services/agentApi.js`, `agentStream.js` | 대화 상태와 SSE 수신 |
| `src/utils/chatPresentation.js`, `agentSuggestions.js` | 표시 순서·대기 효과·추천 표시 보조 |
| `src/components/CollectionStatus.jsx`, `Footer.jsx` | 사용자용 출처·최근 업데이트 안내 |
| `src/services/exportProviders.js` | XLSX 다운로드 코드. 공개에서는 실행 차단 |
| `public/assets/providers/` | 보유 사업자 로고 PNG |
| `tests/*.test.mjs` | API·유틸·UI 상태 관련 Node 테스트 |

## 6. 가격 API에서 이미 맞춘 핵심 계약

기준 문서: [Notion API 명세 v0.2](https://app.notion.com/p/API_-v0-2_261113-417690624d2380b68dacf3a70f3660e5). 과거 v0.1·대화의 초안보다 최신 확정 안내와 실제 계약을 우선한다. 이 문서 작성에서는 Notion 원문을 새로 열람하지 않았다.

- Base URL: `/api/v1/prices`. `success/data/error` 래퍼를 사용한다. 가격 조회는 인증 없는 GET이라는 팀 안내를 기준으로 구현했다.
- PRICE-001 `/summary`: 요약 원본 값을 표시한다. FE가 사업자 목록으로 시장 통계를 재집계하지 않는다.
- PRICE-002 `/history`: 시장 주간 추이와 `offering_id`별 상품 추이에 사용한다. 기간은 1·3·6·12개월, `snapshot_date` 기준 UTC 달력 개월이다. 없는 주를 관측값처럼 만들어 채우지 않는다.
- PRICE-003 `/providers`: 사업자와 `configurations[]`. 상품 이름·로고가 null이어도 전체 목록을 실패시키지 않는다. 상품 ID를 행·즐겨찾기 기준으로 사용한다.
- PRICE-004 `/offerings/{id}`: 상세 사양·가격과 `listing_status`, `fetched_at`. 필터된 목록에서 안 보인다는 이유만으로 내려간 상품이라고 판정하지 않는다.
- PRICE-005 `/filters`: 국가·사업자·계약·약정·수량·가격·메모리 선택지와 범위의 기준. 기본 수량 1~72·가격 0~50을 항상 보내지 않는다. 서버 기본 경계와 같은 조건은 생략한다.
- PRICE-006 `/models`: 모델 목록. 표시 순서는 B300 → GB300 NVL72 → VR200 NVL72 → GB200 NVL72 → H100 → H200. 빈 응답·요청 실패의 고정 탭 fallback과 실제 모델 응답을 구분한다.
- PRICE-007 `/changes`: 클라이언트·검증 코드는 있으나 변경 이력 영역은 사용자 요청으로 현재 화면에 연결하지 않는다.
- OPS-002 `/api/v1/ops/collection-status`: 사용자용 최근 데이터 업데이트 표시. `ARCHIVE_IMPORTED`는 ‘파일 적재’. 내부 로그·실패 횟수를 사용자 안내에 나열하지 않는다.
- MST는 내부용이므로 공개 화면에 연결하지 않는다. PRICE-008·COST/OFFER는 과거 확정 안내에서 보류·미구현이며 새 계약 없이 임의로 추가하지 않는다.

### 값과 표시에서 유지할 기준

- 가격·통계 단위는 **USD / GPU 1장 / 1시간**. 8장 상품의 전체 가격은 별도 표시한다. 1장당 비교 단가가 곧 1장 대여 가능을 뜻하지는 않는다.
- 약정은 12·36만 하드코딩하지 않고 양의 정수 개월·null·전체를 처리한다. 선택지가 비면 `contract_months`를 생략한다.
- 국가 필터는 **사업자 본사 국가**다. `regions[].code`를 보내고 label이 null이면 국가명을 생성한다. 실제 판매 지역이라고 설명하지 않는다.
- 필터 메모리 자리는 모든 모델에서 같은 위치에 두되, 현재 코드에서 메모리 조건을 실제로 보내는 모델은 H100이다. 지원하지 않는 모델에 임의 조건을 추가하지 않는다.
- 서버 범위가 null이면 준비 중·비활성, min=max이면 고정값으로 표시한다. 모델 변경 시 새 선택지와 범위에 맞춰 선택값을 복원한다.
- 집계는 확정 단일 가격(팀 기준 VALID)이다. 현재 코드는 `valid`/`VALID`/이전 `confirmed`를 구분해 호환한다. 시작가·범위가를 확정 통계에 섞지 않는다.
- 재고 숨김은 목록에만 적용한다. 시장 요약·추이에 같은 조건이 적용된다고 말하지 않는다. 재고 원형 표시는 글자 중심에 정렬한다.
- CPU 표시 라벨은 `CPU`, 응답 필드명은 그대로 `vcpu`다.
- 출처는 ‘가격 수집 출처’. `source_url`을 FE에서 공식 상품 페이지로 추측해 바꾸지 않는다.
- API 로고 → 실제 보유 로고 파일 → 이니셜 순으로 대체한다. 없는 PNG를 무작정 요청하지 않는다.

## 7. 즐겨찾기와 그래프

- 즐겨찾기는 **회사 전체가 아니라 상품 구성 각각**에 건다. 상품 표 첫 열의 별로 조작하고 제목 행에는 별 제목을 넣지 않는다.
- 저장 위치는 현재 브라우저 localStorage다. 다른 컴퓨터로 자동 동기화되지 않으며 로그인·서버 저장 기능이 아니다.
- 가격 비교의 별 버튼은 같은 목록 영역을 즐겨찾기 상품 기준으로 필터링한다. 별도 장바구니 창을 다시 만들지 않는다.
- 가격 추이의 별 버튼은 기존 On-Demand·Spot·Reserved 선에 즐겨찾기 상품 이력을 **추가**한다. 시장 선을 대체하지 않는다.
- 추가 선의 색은 시장 선의 파랑·주황·초록과 구분한다. 툴팁에 사업자 로고·이름·상품을 표시한다.
- 즐겨찾기한 상품 이름 칩을 그래프 위에 나열하지 않는다. 별 버튼을 켜도 그래프 위치를 움직이지 않는다.
- 선·점·최고/최저 라벨이 선 진행에 맞춰 나타나는 효과를 1·3·6·12개월에 유지한다. 선 표시를 전부 꺼도 빈 그래프의 축·영역은 유지한다.
- 상품별 이력은 PRICE-002 `offering_id`로 각각 조회한다. 병렬 요청 수 제한·AbortController·상품별 오류 격리를 유지한다.
- 데이터가 한 주뿐이면 점 하나가 정상이다. 데모에는 실제 상품별 이력이 없을 수 있으며 가짜 과거 선을 만들지 않는다.
- PRICE-004가 `delisted`일 때만 ‘목록에서 내려감 · 마지막 확인 M/D (UTC)’로 안내한다. 404·필터 누락·품절을 판매 종료로 단정하거나 즐겨찾기를 자동 삭제하지 않는다.

## 8. AI 채팅 계약과 UX

상세 문서: `docs/agent-api.md`. AI 팀 제공 기준은 `feat/47-chat-suggestions`의 `docs/frontend-sse.md`다. 과거 GitHub 링크가 있다는 이유만으로 새 버전까지 확인했다고 주장하지 않는다.

- 실제 요청: `POST /api/v1/chat/stream`, JSON 본문은 **`message`만** 보낸다.
- `conversation_id`, `messages`, 화면 필터 `context`를 임의로 보내지 않는다. 현재 서버 계약에서는 추가 필드가 거부될 수 있다.
- SSE의 상태·토큰·최종 result·done·error를 구분한다. 최종 결과와 정상 완료를 확인한 뒤 추천 질문을 노출한다.
- `suggested_questions`는 최대 3개이며 0~2개도 정상이다. FE가 추천 질문을 임의 생성하거나 복제해 3개로 채우지 않는다.
- 새 요청 중 이전 추천을 숨기고, 추천 클릭 시 선택한 사용자 질문이 먼저 보이게 한다. 점 세 개 대기 효과에는 박스를 두지 않는다.
- 답변은 Markdown으로 표시한다. Enter 전송 / Shift+Enter 줄바꿈 / 한글 조합 중 오전송 방지를 유지한다.
- 작은 화면에서 채팅은 전체화면, 상단 로고 유지, 마스코트는 숨긴다. 데스크톱에서는 기존 작은 채팅창을 유지한다.
- 답변 반복·추천 의미 중복·서버 기억·조회 0건은 표시 문제와 구분해 AI 팀에 확인한다. FE에서 생성 로직·DB·프롬프트를 대신 수정하지 않는다.
- 과거 AI 서버는 공유 데모 메모리였으므로 사용자별 세션이 있다고 가정하지 않는다. 계약이 바뀌면 최신 팀 문서를 다시 확인한다.

## 9. 요약 영역에서 가장 최근 적용한 UI

- 세 가격은 같은 기준선·크기로 정렬한다. 숫자는 최종값 95%에서 시작해 0.5초 동안 도달한다. 계산기에는 애니메이션 중 값이 아닌 원본 최저 단가를 준다.
- 공통 단위는 요약 영역 오른쪽 아래에 한 번 표시한다.
- 가격순 최대 3개 사업자의 순위·로고·이름·가격은 4초마다 시계처럼 전환한다. 전환은 마우스 호버·키보드 포커스·화면 이탈·모션 감소 설정을 존중한다. 멈춤·다음 아이콘은 없다.
- 변동이 실제 동일하면 `— 0.0`, 비교할 전일 값이 없으면 `—`다. 둘을 같은 의미로 취급하지 않는다.
- 데모 전일 값은 UI 시연용이다. PRICE-001에는 전일 요약이 없으므로 실제 API 모드에서 주간 이력이나 상품 변경 이력을 전일 비교로 대체하지 않는다.
- 예상 이용요금은 최저 단가 × 사용 시간이다. 입력칸은 좁고 중앙 정렬이며 ‘예상 이용요금’ 제목을 중복 노출하지 않는다. 판매자 원가·권장 판매가 기능으로 바꾸지 않는다.
- 가격 비교는 처음 10개와 더보기, 상품 가격·출처의 세로 중심 정렬을 유지한다.
- 공개 빌드의 엑셀 다운로드 버튼은 비활성화하고 화살표를 붙이지 않는다. 현재 `import.meta.env.DEV`로 개발 환경만 허용한다.

## 10. 다음 UX 개편 방향과 미완료 과제

사용자의 최신 큰 방향은 **더 풍부한 UI/UX와 한 자리에서 비교·판단을 끝내는 화면**이다. 과거의 ‘정렬을 우선하고 기존 디자인을 유지’하는 기준은 중요하지만, 새 개편 요청에서는 기존 화면을 그대로 복제하는 것이 목표는 아니다.

다만 통합 대시보드 구현은 아직 시작 전이다. 개편 요청을 받으면 다음 순서로 진행한다.

1. 현재 화면을 띄워 실제 레이아웃·모바일 상태와 기능 흐름을 확인한다.
2. 모델·필터·가격 현황·시장/즐겨찾기 추이·상품 비교·상세·AI를 어떤 공통 조건으로 연결할지 제안한다.
3. 사용자는 바뀔 모습을 이미지로 미리 확인하는 것을 선호한다. 큰 변화는 시안 또는 별도 미리보기로 구체화한다.
4. 개편 브랜치에서 FE만 구현하고, 기존 API 서비스·SSE·예외 처리와 저장한 상품 ID를 유지한다.
5. 새 사이트로 분리할지는 사용자 결정이다. 새 공개 사이트를 이미 만들었거나 이전을 끝낸 것으로 쓰지 않는다.

남은 외부 의존 사항은 공개 HTTPS BE/AI 서버·CORS·공개 데이터 범위, Agent와 대시보드의 통계 정합, 실제 전일 비교 데이터, 원가·권장 판매가의 확정 계약이다. 제공 완료 여부는 다음 작업 시 다시 확인한다.

## 11. 공개 사이트·배포·로컬 검증의 구분

기존 공개 주소: `https://opus-5pus.amina258066.chatgpt.site/`

- 과거 합의는 공개 데모 유지였다. 현재 공개 서버가 준비됐는지는 이 문서 작성에서 확인하지 않았다.
- Git 커밋·푸시만으로 위 사이트가 자동 갱신된다고 가정하지 않는다. 별도 사이트 배포 작업이 필요하다.
- 현재 공개 가격·AI를 실제 값으로 바꾸려면 HTTPS endpoint, 허용 Origin, 서버 버전, 데이터·공개 범위, CORS와 실제 요청 성공을 먼저 확인한다.
- 로컬에서 실제 DB를 쓴 이력이 있어도 공개 사이트의 실연동 완료로 쓰지 않는다.
- 이전 기록의 ‘6개 모델 정상’, API 141건·대표 상품 22개·FE 테스트 141개·AI 6턴 점검 등은 과거 검증이다. 이 인수인계를 작성하며 다시 실행한 수치가 아니다.
- BE 로컬은 확인 시 `refactor/10-getdeploying-schema-be` / `efffeb3`, AI는 `feat/47-chat-suggestions`였다. 다른 팀 원격의 최신 상태·집의 실행 버전까지 보장하지 않는다.
- 데이터 백업에 상품이 많아도 AI가 요구하는 수집 종류·관측 이력이 없으면 조회 0건이 될 수 있다. FE가 DB 내용을 바꿔 우회하지 않는다.

## 12. 변경 후 확인과 커밋 범위

```sh
node --test tests/*.test.mjs
npm run build
git diff --check
git status --short --branch
```

- `npm test`는 없다. 테스트를 실행했다면 실제 통과/실패 결과를 보고한다.
- UI 변경은 가능하면 데스크톱·모바일, 밝은/어두운 모드, 빈 상태·오류 상태를 해당 변경 범위에서 확인한다.
- API 변경은 정상 응답뿐 아니라 null·빈 결과·400/404·느린 이전 응답·취소를 확인한다. API 서버가 없으면 실연동 검증은 못 했다고 구분한다.
- 문서만 수정한 작업에 앱 테스트가 새로 통과했다고 적지 않는다.
- 푸시를 요청받으면 실제 diff에 FE 파일만 있는지 확인하고 정확한 원격 URL·대상 브랜치를 사용한다. `.env.local`, DB 백업, BE/AI 폴더, `node_modules`, `dist`를 커밋하지 않는다.
- PR·dev 병합·main 병합·fav 갱신·공개 배포는 사용자가 요청한 범위에만 반영한다.

## 13. 자세한 기존 연동 문서

- `README.md`: 설치·실행·환경변수·전체 개요
- `docs/price-api.md`: PRICE·OPS 응답과 FE 처리
- `docs/agent-api.md`: SSE·추천 질문·대화 표시
- `docs/favorites.md`: 상품 즐겨찾기·개별 이력·목록 상태
- `docs/ops-api-review.md`: 공개용 업데이트 안내와 내부 운영 API 구분
- `docs/master-api-review.md`: MST 미사용 합의
- `docs/cost-api-review.md`: 원가·권장 판매가 보류 범위

## 14. 집에서 GPT에게 처음 보낼 문장

> 이 프로젝트는 5PUS GPU 가격 비교 서비스의 프론트엔드야. 먼저 AGENTS.md와 docs/FRONTEND_HANDOFF.md를 읽고 실제 Git 상태·현재 코드를 확인해. 백엔드와 AI의 코드·환경변수·DB는 수정하지 말고 프론트엔드만 작업해. main·dev·fav는 그대로 두고 새 통합 UX는 codex/dashboard-workspace-redesign에서 이어갈 거야. 공개 사이트는 별도 지시 전까지 데모 모드를 유지해. 과거 검증 기록과 지금 확인한 결과를 구분하고, 내가 다음에 요청하는 작업부터 이어가 줘.
