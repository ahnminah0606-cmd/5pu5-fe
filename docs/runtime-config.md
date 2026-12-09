# 공개 런타임 설정과 배포 브랜치

2026-11-26: 팀 main `f45a51d`의 Dockerfile·배포 CI·ConfigMap 읽기를 `codex/ui-evolution`에 합쳤다. 팀 main/dev/fav에는 푸시하지 않는다. 이 브랜치는 main 대상 PR이나 main push 전에는 운영 이미지 발행을 시작하지 않는다.

배포 이미지의 `/runtime-config.json`은 EKS ConfigMap으로 교체한다. 모든 값은 문자열이며 비밀 값이 아니다. 브라우저 토큰·사용자 비밀번호·BE 키를 넣지 않는다. 아래는 운영 API 준비 후 infra 담당자가 적용할 수 있는 예시이며 이 FE 작업에서 infra 설정이나 실서버를 바꾸지는 않았다.

```json
{
  "priceDataMode": "api",
  "priceApiBaseUrl": "/api/v1/prices",
  "agentMode": "api",
  "agentEndpoint": "/api/v1/chat/stream",
  "authEnabled": "true",
  "authApiBaseUrl": "/api/v1",
  "costApiEnabled": "true",
  "costApiBaseUrl": "/api/v1"
}
```

가격·채팅 모드는 `api` 또는 `demo`, 켜짐 값은 `"true"` 또는 `"false"`다. 실제 채팅/원가는 인증이 필수라 해당 기능을 켜면 인증도 켜진다. 모드를 바꾼 뒤 페이지를 새로고침한다. 원가/로그인 주소는 `/auth/login`, `/cost/calculate` 등이 붙기 전 공통 `/api/v1`까지다.

화면을 렌더링하고 인증 서비스를 만들기 전에 설정 파일을 먼저 읽는다. 가격 요청·데모 문구·일별 이력·바닥글·채팅 로그인 여부가 같은 설정을 사용한다. 파일을 읽지 못하면 오류와 재시도를 표시하고 데모로 대체하지 않는다. 빈 객체 `{}`는 Vite 빌드 기본값으로 호환한다.

`npm run dev`는 설정 파일을 요청하지 않고 `.env`의 기존 VITE 값을 쓴다. Docker 기본 빌드는 가격·채팅 API 모드이며 원가 API 기본값은 비활성이다. 공개 Sites 시안은 별도 데모 빌드와 빈 설정 파일을 유지한다.

GitHub Actions CI·ECR 발행·infra PR 생성은 main에서 받은 원본을 유지했다. 이 브랜치 푸시는 운영 배포나 infra 수정과 별개다.

## 이번 병합 검증

단위 테스트 213개와 Vite 배포 빌드가 통과했다. 데모로 빌드한 정적 파일에 별도 런타임 설정을 제공해 인증·원가 활성화, `/runtime-auth/auth/login`, `/runtime-auth/me`, `/runtime-cost/cost/calculate`, `/runtime-cost/me/cost-calculations` 경로와 Bearer 헤더를 브라우저에서 확인했다. 응답은 로컬 검증 대역이며 운영 API 검증과 구분한다.

Docker 빌드는 `nginxinc/nginx-unprivileged:stable-alpine` 메타데이터를 Docker Hub에서 받는 단계의 DeadlineExceeded로 중단됐다. Dockerfile 빌드 단계나 앱 컴파일 실패는 아니지만 최종 이미지 검증은 완료하지 못했다. GitHub Actions의 Linux 이미지 빌드 결과를 점검해야 한다.

## 2026-12-09 GPU 뉴스 BE 연동

선택 키 `newsDataMode`(`api`/`demo`)와 `newsApiBaseUrl`을 추가했다. 둘 다 생략하면 뉴스는 `priceDataMode`를 따르고 주소는 `priceApiBaseUrl`에서 `/prices`를 뗀 값(없으면 `/api/v1`)을 쓴다. 지금 infra 설정(`priceDataMode: "api"`, `priceApiBaseUrl: "/api/v1/prices"`)이면 추가 키 없이 `GET /api/v1/news?limit=50`을 호출한다. 공개 데모처럼 가격이 demo이면 예시 기사 파일을 그대로 쓴다. API가 실패해도 예시 기사로 바꾸지 않는다.

## 2026-12-08 뉴짭2 UI 운영 반영

운영 AI 이미지 `afdaf0a`의 ChatRequest에는 `view_context`가 없고 모르는 필드를 거부한다. FE는 `agentWorkspaceEnabled`를 기본 `"false"`로 두어 기존 질문·대화 ID·새 대화 요청만 보낸다. 화면은 최신 UI를 사용하며 기본 채팅을 유지한다. AI `feat/85` dfbc877 이후 계약을 지원하는 버전이 실제 배포된 뒤 infra 런타임 설정에 `"agentWorkspaceEnabled": "true"`를 추가하면 화면 상태 전달·AI 화면 동작 연결을 사용할 수 있다. 데모의 `agentDemoWorkspace`와는 별도이며 인증·가격·원가 API 설정은 바꾸지 않는다.
