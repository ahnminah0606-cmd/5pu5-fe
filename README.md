# 5PUS React

5PUS 기존 시안의 디자인과 동작을 React로 옮긴 로컬 개발 프로젝트입니다.

## 실행

Node.js 20.19 이상(22 버전은 22.12 이상)이 필요합니다.

```sh
npm install
npm run dev
```

브라우저에서 http://127.0.0.1:3000/ 를 엽니다. 코드를 수정하고 저장하면 화면에 반영됩니다. 3000 포트를 다른 프로그램이 사용 중이면 서버가 시작되지 않으므로 해당 프로그램의 포트를 확인하세요.

## 주요 파일

- `src/App.jsx`: 화면 상태, 필터, 비교표, 출처 창, 시연용 로그인·채팅 연결
- `src/components/Landing.jsx`: 시작 화면, 소개, 푸터
- `src/components/GpuCard.jsx`: 최근 본 GPU 카드
- `src/components/PriceChart.jsx`: 가격 그래프와 변경 이력 계산
- `src/styles.css`: 기존 시안의 디자인과 반응형 배치
- `src/services/data.js`: 가상 가격 데이터
- `src/services/marketApi.js`: 시연용 데이터 조회·로그인·답변 함수. 향후 백엔드 연결 위치
- `public/assets/`: 로고, 캐릭터, 글꼴
- `public/loading.html`, `public/404.html`: 기존 보조 화면

## 현재 범위

랜딩, 대시보드, 필터, 최근 본 GPU, 계약기간별 비교표, 가격 그래프, 변경 이력, 출처 상세, 모바일 메뉴, AI 패널, 데모 세션을 구현합니다.

가격·약정·이력은 기존 시안의 **가상 데이터**이며 GPU Finder 실제 수집본이 아닙니다. 최근 90일을 선택해도 샘플에 들어 있는 10월 이력만 표시됩니다. 약정 이력은 데모 가격 비율을 적용한 시각화이며 실제 관측 이력이 아닙니다.

로그인은 실제 계정을 만들지 않으며 비밀번호를 저장하거나 외부 서버에 전송하지 않습니다. AI는 실제 LLM이 아닌 규칙 기반 시연입니다. 백엔드·데이터·AI 연동은 별도로 필요합니다.

기존 정적 사이트와 공개 사이트는 변경하지 않았습니다.

## 배포용 파일 생성

```sh
npm run build
npm run preview
```

`dist/`에 배포용 파일이 생성됩니다. 현재 프로젝트는 로컬 개발용이며 자동으로 공개 사이트에 배포되지 않습니다.

## 가격 데이터 API 연결

기본은 고정 데이터를 사용하는 `demo` 모드입니다. `.env.example`의 `VITE_PRICE_DATA_MODE`와 `VITE_PRICE_API_BASE_URL`로 실제 서버 조회를 선택합니다. API 모드에서는 오류가 나도 데모 데이터로 대체하지 않습니다.

요청·응답 예시, 필터 전달, 빈 데이터·오류 처리 및 팀 합의 항목은 [가격 API 연동 안내](docs/price-api.md)를 참고하세요. 채팅은 [Agent API 연동 안내](docs/agent-api.md)를 따릅니다.

연결 코드 검증: `node --test tests/*.test.mjs`

실제 AI는 `/ai-api/api/v1/chat/stream` 개발 프록시로 SSE를 수신합니다. 환경변수와 서버 준비 확인은 Agent API 연동 안내를 참고하세요. 일반 Spring 응답은 `success/data/error` 규격을 사용하며 Agent SSE와 구분합니다.

## GitHub Actions 배포

`main` 대상 PR은 GitHub 호스팅 러너에서 테스트와 Linux 이미지 빌드를 실행합니다. `main` push가 같은 검사를 통과하면 `opuo` 그룹의 캠퍼스 러너가 ECR에 `frontend-<전체 커밋 SHA>` 이미지를 발행합니다. 이후 GitHub 호스팅 러너가 `5PU5/infra`의 `main`을 대상으로 `deploy/frontend-<SHA 앞 12자리>` PR을 엽니다. 같은 커밋을 재실행하면 기존 이미지와 PR을 재사용합니다.

첫 발행 전 `infra/main`에 `bootstrap/frontend/`와 프론트엔드 배포 워크플로우를 준비합니다. 첫 태그 PR은 Deployment와 Service를 `k8s/frontend/`로 옮기고 실제 ECR 태그를 기록합니다. 이후 태그 PR은 Deployment의 이미지만 갱신합니다. 태그 PR이 병합되면 infra Actions가 EKS에 적용하고 새 Pod의 준비 상태를 확인합니다.

인증에는 프론트엔드 저장소의 Actions 변수 `INFRA_APP_CLIENT_ID`와 Secret `INFRA_APP_PRIVATE_KEY`를 사용합니다. 앱은 `5PU5/infra`에 설치하며 Contents와 Pull requests 쓰기 권한이 필요합니다.

배포 이미지는 Nginx로 정적 파일을 8080 포트에서 제공합니다. Docker 이미지의 기본 경로는 가격 조회 `/api/v1/prices`와 채팅 `/api/v1/chat/stream`입니다. 각 API에는 해당 Ingress 경로와 서비스가 필요합니다.

EKS에서는 `5PU5/infra`의 `k8s/frontend/runtime-config.json`이 ConfigMap을 통해 제공됩니다. 가격 조회는 `priceDataMode`와 `priceApiBaseUrl`, 채팅은 `agentMode`와 `agentEndpoint`로 설정합니다. 이 파일의 값은 브라우저에 공개됩니다. 설정 PR 배포 후 페이지를 새로고침하면 같은 이미지에 새 값이 적용됩니다.

`npm run dev`는 기존 `.env`의 `VITE_*` 설정을 사용하며, 기본은 데모입니다. 배포 빌드에도 빈 `runtime-config.json`이 포함되므로 ConfigMap 없이 실행하면 기존 빌드 기본값을 사용합니다.
