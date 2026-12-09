# 5PUS Frontend

<!-- # 2026-11-13 | 현재 가격 API·SSE 연동과 실제 검증 범위에 맞춰 실행 안내 갱신 -->

GPU 클라우드 가격을 **USD / GPU 1장 / 1시간** 기준으로 비교하는 React 프론트엔드입니다. 가격 현황·가격 추이·사업자 비교·상품 상세·필터·상품 즐겨찾기와 Agent 채팅을 제공합니다. 엑셀 다운로드 코드는 유지하되 공개 배포 빌드에서는 비활성화하며 개발 서버에서만 사용할 수 있습니다.

## 실행

Node.js 20.19 이상(22 버전은 22.12 이상)이 필요합니다.

```sh
npm install
npm run dev
```

http://127.0.0.1:3000/ 에서 확인합니다. 저장한 변경은 개발 서버에 반영됩니다. 3000 포트를 다른 프로그램이 사용하면 서버가 시작되지 않습니다. 실행 스크립트는 포트를 자동 변경하지 않습니다.

## 데이터 연결

가격과 채팅은 각각 독립적인 데모/API 모드를 사용합니다. `.env.example`을 참고해 개인 설정은 `.env.local`에 저장하고 변경 후 개발 서버를 재시작합니다.

로컬 개발 프록시 예시:

```dotenv
VITE_PRICE_DATA_MODE=api
VITE_PRICE_API_BASE_URL=/price-api/api/v1/prices
VITE_PRICE_PROXY_TARGET=http://127.0.0.1:8080
VITE_AGENT_MODE=api
VITE_AGENT_ENDPOINT=/ai-api/api/v1/chat/stream
```

- 가격: `/price-api`를 제거해 지정한 BE로 전달합니다. 기본 대상은 8080이며 별도 검증 서버가 8081이면 FE 프록시 대상만 맞춥니다.
- Agent: `/ai-api`를 제거해 로컬 8000으로 전달합니다. 실제 요청은 `POST /api/v1/chat/stream`, 본문은 `message`만 사용합니다.
- 뉴스: `VITE_NEWS_DATA_MODE`를 비우면 가격 모드를 따릅니다. api이면 BE `GET /api/v1/news?limit=50`(가격 API 주소에서 `/prices`를 뗀 곳), demo이면 `public/news-articles.json` 예시 기사를 읽습니다. 뉴스만 실제로 보려면 `VITE_NEWS_DATA_MODE=api`와 `VITE_API_PROXY_TARGET`을 BE 주소로 둡니다.
- API 모드에서 오류가 나도 데모 답변·가격으로 대체하지 않습니다. 가격 모드 기본값은 demo이며 채팅은 명시적 모드 또는 endpoint 유무로 선택합니다.
- Vite 프록시는 개발 서버 전용입니다. 공개 연결에는 HTTPS API·배포 프록시·CORS 확인이 필요하며 localhost를 배포 주소로 쓰지 않습니다.
- `VITE_` 값은 공개됩니다. DB 비밀번호·서버 API 키를 넣지 않습니다. 백엔드·AI 서버의 코드·환경변수는 각 담당자가 관리합니다.

## 현재 구현과 검증 범위

- 최신 기준은 [API 명세 v0.3](https://app.notion.com/p/API_-v0-3_261119-41d690624d2380bd9e2bfac380c2fc5b)와 BE 확정 안내입니다. PRICE-001~006 및 OPS-002를 화면에 사용하며, PRICE-007 클라이언트·응답 검증은 유지하지만 현재 화면에서는 호출하지 않습니다. 모델·선택지·범위는 API를 사용하며 가격·상품 구성의 null과 오류를 구분합니다.
- 실제 가격 추이는 `interval=daily&tz=Asia/Seoul`로 요청하고 한국 날짜를 그대로 표시합니다. 기존 데모는 주간·UTC 표본을 유지하며 일별 관측처럼 바꾸지 않습니다.
- 즐겨찾기는 상품 ID·모델별로 현재 브라우저에 저장합니다. 상품 추이는 PRICE-002 offering_id, 목록 상태는 PRICE-004 listing_status/fetched_at을 사용합니다. 서버에 즐겨찾기를 저장하지 않습니다.
- 제공된 시험 데이터 기준 연동과 당시 dev의 6개 모델 정상 동작을 확인했습니다. BE팀은 11/16 주말 데이터를 넣은 로컬 BE와 당시 fav 화면도 정상 통신했다고 공유했습니다. 이후 변경·새 정식 데이터·공개 HTTPS 환경은 별도 재검증 대상입니다.
- 현재 공개 시안은 배포용 API 준비 전까지 데모 모드입니다. 데모에는 공개 표본과 UI 확인용 합성 상품 구성이 섞여 있으며 실제 계약·견적 자료가 아닙니다.
- Agent는 실제 SSE 처리, Markdown 답변, 중단·재시도, Enter 전송·Shift+Enter 줄바꿈, 모바일 전체화면을 지원합니다. 로컬 실제 스트림 완료는 확인했으나 정식 데이터 근거·공개 배포 검증은 별도입니다.
- v0.3 PRICE-008은 BE 구현 완료, FE 미연결입니다. MST는 내부용으로 공개 화면에서 사용하지 않습니다. 원가 계산·기록 API와 로그인은 로컬 BE 계약에 맞춰 연결했으며 기본 비활성화입니다. [연동 안내](docs/cost-api-review.md)의 별도 활성화·공개 데모 경계를 따릅니다.
- 공통 로그인·원가 기록 저장은 준비된 API에서 활성화합니다. 공개 Sites 시안은 데모 모드를 유지합니다.

## 주요 파일

| 파일 | 역할 |
|---|---|
| `src/App.jsx` | 모델·적용 필터·화면 상태와 영역 연결 |
| `src/services/priceApi.js` | 가격/수집 현황 API, 쿼리·응답 검증, 데모 분리 |
| `src/hooks/usePriceData.js` | 요청 취소·로딩·오류·재시도 |
| `src/components/GpuFilterPanel.jsx` | 서버 선택지·범위, 적용 전 결과 개수 |
| `src/components/PriceSummary.jsx` | 가격 요약과 예상 이용요금 연결 |
| `src/components/MarketPriceHistory.jsx`, `src/hooks/useFavoriteHistory.js` | 시장·즐겨찾기 상품의 가격 추이 |
| `src/hooks/useFavoriteOfferings.js`, `src/hooks/useFavoriteDetails.js` | 브라우저 즐겨찾기 저장·상품 목록 상태 조회 |
| `src/components/PriceChanges.jsx` | 현재 화면에서 사용하지 않는 가격 변경 이력 컴포넌트 |
| `src/components/ProviderList.jsx`, `src/components/ProviderDetails.jsx` | 사업자 순위·구성·상품 상세 |
| `src/services/exportProviders.js` | 전체 조회 목록의 XLSX 다운로드 |
| `src/services/agentApi.js`, `src/services/agentStream.js` | 채팅 모드·SSE 처리 |
| `src/hooks/useAgentChat.js`, `src/components/AgentChat.jsx` | 대화 상태·채팅 화면 |
| `src/styles.css`, `src/components/landing.css` | 스타일·반응형 배치 |
| `public/assets/` | 로고·캐릭터·글꼴 |

## 연동 문서

- [가격 API 연동 안내](docs/price-api.md): 현재 경로·쿼리·null·범위·약정·출처·엑셀
- [Agent SSE 연동 안내](docs/agent-api.md): 이벤트 계약·로컬 설정·검증 범위
- [운영 및 수집 API 검토](docs/ops-api-review.md): 공개용 갱신 안내와 내부 API 구분
- [MST API 검토](docs/master-api-review.md): 내부용 API 미사용 합의
- [원가·권장 판매가 검토](docs/cost-api-review.md): 확정 전 보류 범위
- [상품 즐겨찾기](docs/favorites.md): 브라우저 저장·상품별 추이·목록에서 내려간 상품 처리

## 확인과 빌드

```sh
node --test tests/*.test.mjs
npm run build
npm run preview
```

빌드는 `dist/`를 생성합니다. 빌드·커밋·푸시만으로 공개 사이트가 자동 갱신되지는 않습니다. 공개 배포와 모드 전환은 별도 작업입니다. 자동 테스트 통과도 정식 데이터·운영 서버 검증을 대신하지 않습니다.

## GitHub Actions 배포

`main` 대상 PR은 GitHub 호스팅 러너에서 테스트와 Linux 이미지 빌드를 실행합니다. `main` push가 같은 검사를 통과하면 `opuo` 그룹의 캠퍼스 러너가 ECR에 `frontend-<전체 커밋 SHA>` 이미지를 발행합니다. 이후 GitHub 호스팅 러너가 `5PU5/infra`의 `main`을 대상으로 `deploy/frontend-<SHA 앞 12자리>` PR을 엽니다. 같은 커밋을 재실행하면 기존 이미지와 PR을 재사용합니다.

첫 발행 전 `infra/main`에 `bootstrap/frontend/`와 프론트엔드 배포 워크플로우를 준비합니다. 첫 태그 PR은 Deployment와 Service를 `k8s/frontend/`로 옮기고 실제 ECR 태그를 기록합니다. 이후 태그 PR은 Deployment의 이미지만 갱신합니다. 태그 PR이 병합되면 infra Actions가 EKS에 적용하고 새 Pod의 준비 상태를 확인합니다.

인증에는 프론트엔드 저장소의 Actions 변수 `INFRA_APP_CLIENT_ID`와 Secret `INFRA_APP_PRIVATE_KEY`를 사용합니다. 앱은 `5PU5/infra`에 설치하며 Contents와 Pull requests 쓰기 권한이 필요합니다.

배포 이미지는 Nginx로 정적 파일을 8080 포트에서 제공합니다. Docker 이미지의 기본 경로는 가격 조회 `/api/v1/prices`와 채팅 `/api/v1/chat/stream`입니다. 각 API에는 해당 Ingress 경로와 서비스가 필요합니다.

EKS에서는 `5PU5/infra`의 `k8s/frontend/runtime-config.json`이 ConfigMap을 통해 제공됩니다. 가격 조회는 `priceDataMode`와 `priceApiBaseUrl`, 채팅은 `agentMode`와 `agentEndpoint`, 로그인은 `authEnabled`와 `authApiBaseUrl`, 원가는 `costApiEnabled`와 `costApiBaseUrl`로 설정합니다. 켜짐 값은 JSON 문자열 `"true"`/`"false"`입니다. 이 파일의 값은 브라우저에 공개됩니다. 설정 PR 배포 후 페이지를 새로고침하면 같은 이미지에 새 값이 적용됩니다.

`npm run dev`는 기존 `.env`의 `VITE_*` 설정을 사용하며, 기본은 데모입니다. 배포 빌드에도 빈 `runtime-config.json`이 포함되므로 ConfigMap 없이 실행하면 기존 빌드 기본값을 사용합니다.


전체 런타임 키와 로컬 검증 방법은 [런타임 설정 안내](docs/runtime-config.md)를 참고하세요.
