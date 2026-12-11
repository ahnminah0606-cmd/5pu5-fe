<div align="center">

# 5PU5 Frontend

**GPU 클라우드 가격 비교부터 원가 계산, 견적과 AI 질문까지.**

GPU 임대 가격과 운영 원가를 한곳에서 살펴보는 React 대시보드입니다.

[운영 서비스](https://p8-5.skala-ai.com/#dashboard) · [공개 데모](https://opus-5pus.amina258066.chatgpt.site/) · [로컬 실행](#로컬-실행) · [요구사항 추적](#요구사항-추적)

</div>

---

## 한눈에 보기

![5PU5 서비스 흐름: GPU 가격 비교 → 운영 원가 계산 → 견적과 AI 질문](docs/assets/readme-flow.svg)

- **가격 비교** · 판매처별 GPU 가격과 계약 조건
- **원가 계산** · 청구서와 운영 조건을 반영한 시간당 원가
- **견적과 AI** · 판매가 검토, 견적 작성, 화면 속 데이터 질문

### 바로가기

[주요 화면](#주요-화면) · [화면과 API 연결](#화면과-api-연결) · [로컬 실행](#로컬-실행) · [기술 스택](#기술-스택) · [프로젝트 구조](#프로젝트-구조) · [테스트와 빌드](#테스트와-빌드) · [요구사항 추적](#요구사항-추적) · [배포](#배포)

---

## 주요 화면 <a name="주요-화면"></a>

### GPU 가격 대시보드

모델과 계약 조건별 가격 분포와 추이를 확인합니다.

![GPU 가격 대시보드 실제 화면](docs/assets/readme-price-screen.jpg)

### 원가 계산

청구서를 불러오거나 비용과 GPU 운영 조건을 직접 입력합니다.

![원가 계산 실제 화면](docs/assets/readme-cost-screen.jpg)

### 오푸냥이에게 질문

<img src="public/assets/5pus-mascot.svg" width="36" alt="오푸냥이 마스코트"> 화면에서 보고 있는 가격과 원가에 관해 질문할 수 있습니다.

<img src="docs/assets/readme-agent-screen.jpg" width="350" alt="오푸냥이 추천 질문과 입력창 실제 화면">

<sub>화이트 모드 실제 화면 캡처 · 가격과 표시 내용은 조회 시점에 따라 달라질 수 있습니다.</sub>

| 기능 | 설명 |
|---|---|
| 가격 대시보드 | GPU 모델과 과금 방식을 선택합니다. 가격 분포와 추이를 보고 사업자별 상품 상세에서 GPU 수량, 계약 조건, 가격 출처를 확인합니다. |
| 즐겨찾기와 상품 비교 | 상품을 저장해 다시 비교합니다. 데모 또는 비로그인 상태에서는 브라우저 목록을 사용합니다. 실제 가격 API와 인증이 활성화된 상태에서 로그인하면 계정 목록을 사용합니다. |
| IDC 원가 계산 | 청구서 파일을 열거나 비용을 직접 입력합니다. GPU 운영 조건을 적용해 시간당 원가와 권장 판매가를 확인합니다. |
| 견적 | 저장한 원가 기록을 선택하고 GPU 수량과 이용 기간을 입력해 견적을 작성합니다. |
| Agent 채팅 | 화면에서 보고 있는 가격이나 저장한 원가 기록에 대해 질문합니다. 답변을 생성 순서대로 읽고 같은 대화에서 조건을 바꿔 질문할 수 있습니다. |
| GPU 뉴스 | 시장 관련 기사의 제목과 출처를 확인하고 원문으로 이동합니다. |
| 엑셀 다운로드 | 달러 보기에서 조회한 상품 구성과 가격 요약·추이 등을 `.xlsx`로 내려받습니다. 조회 실패, 빈 목록, 다운로드 진행 중에는 사용할 수 없습니다. |

---

## 화면과 API 연결 <a name="화면과-api-연결"></a>

![화면과 API 연결: 가격 조회와 원가 계산은 Spring API로, Agent 채팅은 로그인 확인 후 FastAPI와 SSE로 연결됩니다.](docs/assets/readme-api-flow.svg)

청구서는 5MB 이하의 원화 `.xlsx`를 지원합니다. 브라우저에서 청구서 비용 네 항목과 월 시간을 읽고, 사용자가 확인한 값을 서버에 보냅니다. 추가 운영비와 GPU 운영 조건은 직접 입력합니다. [청구서 입력 규칙](docs/cost-invoice-import.md)

가격과 채팅의 데이터 모드는 독립적입니다. 가격만 실제 API에 연결해도 데모 채팅을 사용할 수 있습니다. 실제 가격 추이는 한국 날짜 기준의 일별 관측을 사용하고, API 오류는 화면에 오류 상태로 표시합니다. [가격 연동](docs/price-api.md) | [즐겨찾기](docs/favorites.md) | [채팅 SSE](docs/agent-api.md)

---

## 로컬 실행 <a name="로컬-실행"></a>

### 1. 의존성 설치

**먼저 데모를 실행하려면** Node.js 설치 후 아래 두 명령을 실행하세요. 실제 API 연결 방법은 다음 단계에 있습니다.

```bash
npm ci
npm run dev
```

[http://127.0.0.1:3000/](http://127.0.0.1:3000/)에서 화면을 확인할 수 있습니다.

지원 버전은 **Node.js 22.12 이상인 22.x 또는 20.19 이상인 20.x**입니다. 명령은 저장소 루트에서 실행합니다.

### 2. 확인할 기능에 맞게 연결 설정 <a name="기능별-연결-설정"></a>

| 기능 | 먼저 준비할 서비스 | 외부 API 키 |
|---|---|---|
| 데모 대시보드 | 기본 설정으로 3단계를 진행합니다. | 필요 없습니다. |
| 실제 가격 조회와 계정별 원가 기록 | 백엔드와 PostgreSQL을 실행하고 가격 샘플을 적재합니다. [백엔드 로컬 실행](https://github.com/5PU5/backend/tree/dev#로컬-실행) | 저장된 가격 조회에는 필요 없습니다. 최신 고시 환율 조회용 키는 백엔드에 설정합니다. [백엔드 환율 키](https://github.com/5PU5/backend/tree/dev#기능별-api-키) |
| 로그인 후 실제 AI 채팅 | 백엔드와 같은 DB에 연결한 AI 서버를 실행합니다. [AI 로컬 실행](https://github.com/5PU5/ai/tree/dev#로컬-실행) | OpenAI 키는 AI 서버에 설정합니다. [AI 기능별 키와 발급처](https://github.com/5PU5/ai/tree/dev#기능별-api-키) |

실제 API를 연결할 때는 아래 값을 프론트 저장소 루트의 `.env.local`에 넣습니다. `VITE_` 변수는 브라우저에 공개되므로 서비스 주소와 모드만 설정합니다.

~~~dotenv
VITE_PRICE_DATA_MODE=api
VITE_PRICE_API_BASE_URL=/price-api/api/v1/prices
VITE_PRICE_PROXY_TARGET=http://127.0.0.1:8080

VITE_AUTH_ENABLED=true
VITE_AUTH_API_BASE_URL=/api/v1
VITE_API_PROXY_TARGET=http://127.0.0.1:8080
VITE_COST_API_ENABLED=true
VITE_COST_API_BASE_URL=/api/v1

VITE_AGENT_MODE=api
VITE_AGENT_ENDPOINT=/ai-api/api/v1/chat/stream
VITE_AI_PROXY_TARGET=http://127.0.0.1:8000
~~~

**GPU 뉴스 설정** · GPU 뉴스는 기본적으로 가격 데이터 모드를 따릅니다. API 모드에서는 가격 API 주소에서 `/prices`를 뗀 경로의 `GET /news?limit=50`을 호출하고, 데모 모드에서는 `public/news-articles.json`을 읽습니다. 뉴스만 백엔드에 연결하려면 `VITE_NEWS_DATA_MODE=api`로 설정하고 `VITE_API_PROXY_TARGET`을 백엔드 주소로 지정합니다.

### 3. 연결 확인

설정을 바꿨다면 `npm run dev`를 다시 실행해 개발 서버를 재시작합니다. 데모 모드에서는 로컬 대시보드가 열리는지 확인합니다. 실제 API 모드에서는 B300 가격을 선택한 뒤 브라우저 개발자 도구의 Network에서 `/price-api/api/v1/prices/`로 시작하는 요청과 응답을 확인합니다. 채팅은 가입 또는 로그인 후 가격 질문을 보내 답변이 표시되는지 확인합니다. [로컬 대시보드](http://127.0.0.1:3000/) | [환경 변수 예시](.env.example) | [원가 API](docs/cost-api-review.md)

---

## 기술 스택 <a name="기술-스택"></a>

| 분류 | 기술 | 버전 | 사용 목적 |
|---|---|---|---|
| 실행 환경 | Node.js | `^20.19.0 \|\| >=22.12.0` | Vite 개발 서버, 테스트와 빌드를 실행합니다. |
| UI | React / React DOM | 19.3.1 / 19.3.1 | 선택한 모델과 과금 방식에 맞춰 가격표와 차트를 갱신합니다. |
| 개발과 빌드 | Vite | 7.3.7 | 로컬 API 요청을 중계하고 정적 파일을 빌드합니다. |
| 스타일과 입력 요소 | Tailwind CSS / Base UI | 4.3.5 / 1.9.0 | 대시보드 레이아웃과 공통 필터, 선택창을 구성합니다. |
| 청구서 입력 | ExcelJS | 4.4.0 | 브라우저에서 청구서 셀을 읽어 원가 입력란을 채웁니다. |
| 채팅 스트리밍 | eventsource-parser | 4.1.3 | 생성 중인 텍스트, 최종 결과, 오류 이벤트를 구분합니다. |
| 답변 표시 | react-markdown / remark-gfm | 10.1.0 / 4.0.1 | 답변의 가격 비교표와 출처 링크를 렌더링합니다. |
| 테스트 | Node.js Test Runner | Node.js 내장 | 청구서 파싱, 가격 변환, 원가 요청과 채팅 수신을 검증합니다. |

라이브러리 버전은 `npm ci`가 설치하는 [패키지 잠금 파일](package-lock.json)을 따릅니다.

---

## 프로젝트 구조 <a name="프로젝트-구조"></a>

~~~text
src/
├── App.jsx       화면과 선택 상태 연결
├── components/   가격 비교, 원가 계산, 견적, 뉴스, 채팅 화면
├── hooks/        가격 조회, 즐겨찾기, 채팅 상태 관리
├── services/     API 호출, SSE 수신, 청구서 파일 읽기
└── utils/        가격 표시, 원가 입력 변환, 응답 처리

public/assets/   로고, 글꼴, 사업자 이미지
tests/           화면 로직과 데이터 처리 테스트
docs/            화면별 동작과 API 연동 문서
vite.config.js   개발 서버와 로컬 API 프록시
~~~

---

## 테스트와 빌드 <a name="테스트와-빌드"></a>

~~~bash
node --test tests/*.test.mjs
npm run build
npm run preview
~~~

첫 명령은 가격과 원가 데이터 처리, 청구서 파싱, 스트림 이벤트 등 프론트엔드 테스트를 실행합니다. `npm run build`는 `dist/`를 생성하고 `npm run preview`는 빌드 결과를 로컬에서 제공합니다.

---

## 요구사항 추적 <a name="요구사항-추적"></a>

**요구사항 → 구현 → 검증**

| ID | 요구사항 | 구현 코드 | 테스트 |
|:---:|---|---|---|
| **FR-03** | GPU 시장 가격 비교와 추이 | [가격 요약](src/components/PriceSummary.jsx)<br>[가격 추이](src/components/MarketPriceHistory.jsx) | [가격 API](tests/priceApi.test.mjs)<br>[추이 데이터](tests/historySeries.test.mjs) |
| **FR-04** | Agent에 가격·원가 질문 | [채팅 요청](src/services/agentApi.js)<br>[스트림 처리](src/services/agentStream.js) | [채팅 스트림](tests/agentStream.test.mjs) |
| **FR-05** | 청구서 기반 원가와 판매가 확인 | [청구서 읽기](src/services/readCostInvoice.js)<br>[계산 결과 표시](src/components/CostCalculationFlow.jsx) | [청구서 읽기](tests/readCostInvoice.test.mjs)<br>[계산 결과](tests/costCalculationFlow.test.mjs) |
| **F-08** | 로그인과 즐겨찾기 | [로그인 세션](src/services/authSession.js)<br>[즐겨찾기 API](src/services/favoriteApi.js) | [세션](tests/authSession.test.mjs)<br>[즐겨찾기](tests/favoriteApi.test.mjs) |
| **F-09** | 가격 비교 결과와 조회 조건을 Excel로 내려받기 | [다운로드 버튼·데이터 조회](src/components/ProviderList.jsx)<br>[엑셀 파일 생성](src/services/exportMarketReport.js) | [데이터·조회 조건 검증](tests/exportMarketReport.test.mjs) |

달러 보기에서 조회 결과가 준비되면 다운로드할 수 있습니다.

원가 계산의 청구서 불러오기는 별도 기능입니다. 브라우저에서 `.xlsx`를 읽는 [청구서 파서](src/services/readCostInvoice.js)와 [청구서 파싱 테스트](tests/readCostInvoice.test.mjs)를 참고하세요.

---

## 배포 <a name="배포"></a>

[인프라 배포 가이드](https://github.com/5PU5/infra#readme)

제출용 압축 파일은 GitHub의 대상 브랜치에서 **Code → Download ZIP**으로 받을 수 있습니다. 로컬 폴더를 직접 압축하는 경우 `.env` 등 비공개 설정이 포함되지 않았는지 확인하세요.
