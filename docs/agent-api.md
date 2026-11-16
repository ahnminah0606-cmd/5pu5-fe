# Agent SSE 연동 안내

<!-- # 2026-11-13 | 현재 SSE v1 코드·검증 범위 통합. 과거 미접속 기록과 공개 배포 준비를 구분 -->

현재 FE 구현 기준 (`feat/47-chat-suggestions`, 2026-11-16): [AI팀 frontend-sse.md의 반영 버전](https://github.com/5PU5/ai/blob/65296171bba73339f18284df53908c506298587e/docs/frontend-sse.md), `src/services/agentStream.js`의 `schema_version=1`. 일반 가격 JSON은 [가격 API 안내](price-api.md)의 `success/data/error` 래퍼를 사용하며 SSE와 구분한다. AI 원격 main의 후속 변경까지 반영했다고 간주하지 않는다.

## 연결 구조

| 구성 | 로컬 주소 |
|---|---|
| React 화면 | http://127.0.0.1:3000 |
| Spring 가격 API 기본 예시 | http://127.0.0.1:8080/api/v1/prices |
| FastAPI AI | http://127.0.0.1:8000 |

현재 FE는 Vite의 `/ai-api` 프록시로 로컬 AI에 연결합니다. `vite.config.js`에서 해당 접두사를 제거하고 8000으로 전달합니다. 가격용 `/price-api` 프록시와 별개이며 가격 검증 서버가 8081이어도 AI 경로가 바뀌지는 않습니다. AI 서버의 현재 CORS 설정을 이 문서가 보장하지는 않습니다.

`.env.local` 실제 연결 설정:

```dotenv
VITE_AGENT_MODE=api
VITE_AGENT_ENDPOINT=/ai-api/api/v1/chat/stream
```

설정을 바꾸면 개발 서버를 재시작합니다. `GET http://127.0.0.1:8000/ready`는 준비 상태 확인용이며 실제 모델 답변·DB 가격 근거까지 보장하지 않습니다. AI 서버의 모델·DB·API 키와 서버 설정은 AI 담당자가 관리합니다. FE 연결을 위해 이 설정을 변경하지 않으며 키는 `VITE_*`에 넣지 않습니다.

**배포 연결 주소·인증·게이트웨이는 아직 확정되지 않았습니다.** Vite 개발 프록시는 공개 배포에 포함되지 않습니다. 배포 서버는 HTTPS, SSE 비버퍼링, 충분한 읽기 제한시간이 필요합니다. 공개 사이트에서 localhost 주소를 사용하면 안 됩니다.

## 실제 요청

`POST /api/v1/chat/stream`

```http
Content-Type: application/json
Accept: text/event-stream
```

```json
{ "message": "B300 1년 약정 가격을 비교해 주세요" }
```

질문은 공백 제거 후 1~4000자입니다. `conversation_id`, `messages`, `context`는 **보내지 않습니다**. 추가 필드는 HTTP 400 INVALID_INPUT으로 거부됩니다. 화면 이력·필터를 요청에 붙이지 않습니다. 완료된 질문·답변의 후속 문맥은 AI 서버의 공유 데모 메모리에서 관리합니다. 필요한 GPU 모델·조건은 질문에 명시합니다. 추천 질문은 모델명을 포함하여 그대로 보냅니다.

## SSE 처리

`eventsource-parser`와 `TextDecoderStream`을 사용해 분할 한글·CRLF·복수 프레임·ping 주석을 처리합니다. 재연결·요청 재개는 구현하지 않습니다. 설치 버전은 `package-lock.json`을 기준으로 합니다.

| 이벤트 | 프론트 동작 |
|---|---|
| status | 접수·분석·조회·조건 확인·근거 확인·답변 생성 안내 |
| delta | 해당 요청의 assistant 메시지 한 개에 문자열 누적 |
| result | 누적 내용을 answer로 교체하고 data 원문·suggested_questions·memory_reset_reason 보관. 추천은 done 완료 후 표시 |
| error | 실패 정보 보관. 부분 텍스트는 미완성으로 표시 |
| done | completed/failed 확인 후 로딩 종료. result 없는 성공은 거부 |

각 이벤트의 `schema_version=1`, 요청 ID 일치, 순번(1부터), SSE id(`request_id:sequence`)와 이벤트별 필드를 검사합니다. `done` 없는 EOF·HTTP 오류·JSON 오류·잘못된 이벤트는 성공 처리하지 않습니다.

- `needs_details`, `insufficient_collected_evidence`도 정상 답변입니다.
- 가격 문자열·범위·시작가 문구·null은 변환하거나 재계산하지 않고 `message.evidence`에 보관합니다.
- 출처는 `data.rows`의 source_url/provider/product/fetched_at에서 변환하며 HTTP/HTTPS만 허용합니다.
- 답변은 `react-markdown`과 `remark-gfm`으로 굵은 글씨·목록·표·링크를 표시합니다. raw HTML은 생략하고 `dangerouslySetInnerHTML`은 사용하지 않습니다. 표는 말풍선 내부에서 가로 스크롤하며 외부 링크는 새 탭으로 엽니다.
- 기존 보내기 버튼은 생성 중 같은 크기의 중단 버튼으로 바뀝니다. 실패 시 기존 오류 영역의 다시 시도 버튼으로만 재전송합니다.
- 취소·실패·완료·화면 해제 시 요청을 정리하며 오래된 요청이 새 요청 상태를 지우지 않습니다.
- FE 클라이언트 전체 제한은 75초입니다. 이는 기존 서버 기본 60초를 고려한 값이며 배포 게이트웨이·서버 제한은 AI/배포 담당자와 별도로 확인합니다.

## 코드 위치

- `services/agentStream.js`: 전송·SSE 해석·이벤트 검증·시간제한·출처 변환
- `services/agentApi.js`: 실제/데모 선택. 실제 API에는 질문만 전달
- `hooks/useAgentChat.js`: 요청별 메시지 ID, 상태·부분 답변·중단·재시도
- `components/AgentChat.jsx`: 기존 디자인에 상태 동작 연결
- `services/apiResponse.js`: Spring JSON 공통 응답 전용 (AI SSE에 사용하지 않음)

## 데모와 실제 검증 범위

명시적으로 `VITE_AGENT_MODE=demo`이면 기존 데모를 사용합니다. 모드 생략 시 endpoint가 있으면 API, 없으면 데모입니다. `api` 모드에서 실패해도 데모로 대체하지 않습니다. 로컬 실제 연결에는 위 `.env.local` 예시를 사용하며 개인 설정이 모든 팀원에게 자동 적용되지는 않습니다. 공개 시안은 배포용 AI 주소가 확정되기 전까지 데모 모드를 유지합니다. `.env.local`은 저장소에 커밋하지 않습니다. `VITE_*` 값은 빌드에 포함될 수 있으므로 서버 비밀값을 저장하지 않습니다.

검증 범위는 다음과 같습니다.

- 가짜 SSE 자동 테스트와 별도 브라우저 검증으로 프레임 처리·프록시·최종 답변·FAQ 숨김·중단·중단 후 재전송을 확인했습니다. 실제 모델·가격 근거 품질 검증과는 구분합니다.
- 2026-11-11 로컬 Vite 3000 → `/ai-api` → FastAPI 8000에서 실제 모델 답변의 SSE 완료를 확인했습니다. 당시 DB 가격 관측값은 0건이었으며 `insufficient_collected_evidence`가 반환됐습니다.
- 따라서 ‘실제 SSE 연결 미확인’이라는 과거 설명은 더 이상 현재 상태가 아닙니다. 다만 정식 데이터 가격 답변·출처 품질·공개 HTTPS 연결은 아직 별도 확인 대상입니다.

```sh
node --test tests/*.test.mjs
npm run build
```

실연결 확인: AI 서버 ready → 위 환경변수 → Vite 재시작 → 소수 질문으로 부분 답변·최종 답변·출처 → 중단 후 새 질문 → 오류 확인 순서로 진행합니다.

## 현재 화면과 추가 협의

입력은 Enter로 전송하고 Shift+Enter로 줄바꿈합니다. 한글 조합 중 Enter는 전송하지 않습니다. 전송 버튼은 원형 종이비행기이며 입력 전에도 색상을 유지하되 빈 메시지는 전송하지 않습니다.

- 초기 FAQ는 첫 질문을 보내면 숨깁니다. 답변별 연관 질문은 아래 확정 계약으로 표시합니다.
- 모바일 600px 이하에서 채팅을 열면 전체화면·상단 로고·닫기 버튼을 표시하고 마스코트를 숨깁니다. 데스크톱은 떠 있는 채팅창을 유지합니다.
- 대화 이력이나 화면 필터를 AI 문맥으로 전달하려면 별도 요청 계약 합의가 필요합니다. FE에서 `conversation_id` 등을 임의 추가하지 않습니다.
- 공개 endpoint·인증·게이트웨이와 SSE 비버퍼링·시간제한, 정식 V3 데이터 기반 답변·출처 검증은 AI/배포 담당자와 확인합니다. 원가·권장 판매가나 대화 연속성을 이미 제공하는 것으로 안내하지 않습니다.

## 2026-11-16 · 연관 질문 연결 (AI 작업 브랜치 #47)

- `result.suggested_questions`는 문자열 배열 최대 3개다. result만으로 버튼을 노출하지 않고 정상 `done(completed)` 뒤 최신 assistant 메시지에만 표시한다. 누락/null은 이전 서버 호환을 위해 빈 배열로 처리한다.
- 다음 질문 시작 시 이전 추천을 숨긴다. `[]`, 실패, 중단, done 없는 EOF에는 추천을 표시하지 않는다. 클릭한 문자열을 기존 `message`로 그대로 보내며 별도 API·추천 ID·필터·대화 ID를 추가하지 않는다. 빠른 연속 클릭은 기존 요청 ref로 중복 차단한다.
- 추천은 메시지 스크롤 내부에 배치한다. 입력창·상단 로고·마스코트·모바일 전체화면 크기를 바꾸지 않는다. 명시적 데모 모드에서는 데모에 있는 최저가/추이 질문만 제공하며 API 오류를 데모로 대체하지 않는다.
- `memory_reset_reason`은 null/turn_limit/token_limit을 보존한다. 초기화 후 성공한 답변에 간단히 안내하며 FE 화면의 대화 이력은 자동 삭제하지 않는다. 현재 서버는 데모 대화 하나를 모든 접속자가 공유하고 서버 재시작 시 기억이 사라진다. 최대 10턴·12,000토큰이며 화면 복원·사용자별 격리는 제공하지 않는다. FE에서 서버 설정을 바꾸거나 메모리 토큰을 계산하지 않는다.
- HTTP 오류는 Spring 공통 `success/data/error` 형식의 code/message/details를 보존한다. 이전 422 응답도 호환한다. SSE의 error 이벤트는 별도로 실패 처리한다.
- result.data의 selling_plan, evidence_selection 등 선택 필드는 evidence 원문에 보관한다. FE에서 판매가를 재계산하거나 대표 근거 최대 6개를 전체 상품 수로 바꾸지 않는다.
- 서버 실행 시 AI팀 문서는 Docker의 ai 서비스만 실행하고 collector는 실행하지 않도록 안내한다. FE 수정에서 AI 소스·환경변수·실행 모델·수집기 설정을 변경하지 않는다. 실제 새 서버의 /ready와 소수의 SSE 요청 검증은 AI 담당자가 실행 환경을 준비한 뒤 진행한다.

검증: 모의 SSE로 한글 분할·최종 추천·빈/누락 추천·완료 전 EOF·실패·취소·HTTP 400·전송 본문을 검증한다. 별도 데모 브라우저에서 추천 클릭 후 다음 답변과 이전 추천 숨김을 확인한다. 로컬 8000 서버가 실행되지 않은 경우 이를 실제 AI 연동 성공으로 보고하지 않는다.
