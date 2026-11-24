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

`main` 대상 PR은 GitHub Runner에서 테스트와 Linux 이미지 빌드를 실행합니다. `main` push에서 같은 검사를 통과하면 저장소에 연결된 판교 캠퍼스 Runner가 ECR에 `frontend-<커밋 SHA>` 이미지를 발행하고, `skala-2026` 클러스터의 `p8-5` namespace에서 기존 Deployment의 이미지를 교체합니다. 동일 커밋의 배포를 재실행하면 이미 발행한 태그를 재사용합니다.

최초 배포 전에 `deployment/frontend`에 `frontend` 컨테이너를 준비합니다. 이미지는 Nginx로 정적 파일을 8080 포트에서 제공합니다. 배포 이미지의 기본값은 API 모드입니다. 같은 도메인의 `/api/v1/prices`는 백엔드로, `/api/v1/chat/stream`은 AI 서비스로, `/`는 프론트엔드로 전달하도록 Ingress를 설정합니다. 두 API 주소는 빌드 인자 `VITE_PRICE_API_BASE_URL`, `VITE_AGENT_ENDPOINT`로 변경할 수 있습니다.
