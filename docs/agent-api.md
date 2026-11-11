# Agent SSE 연동 안내

<!-- # 2026-11-10 | AI팀 실제 SSE v1 및 BE 공통 응답 규격 반영. 기존 JSON 제안 폐기 -->

기준: [AI팀 frontend-sse.md](https://github.com/5PU5/ai/blob/daa505bddcc4eae1d526bf5517c8d3c5ff3534d8/docs/frontend-sse.md), [BE 공통 응답 규격](https://app.notion.com/p/414690624d2380359c66d362068462c3).

## 연결 구조

| 구성 | 로컬 주소 |
|---|---|
| React 화면 | http://127.0.0.1:3000 |
| Spring 일반 API | http://127.0.0.1:8080 |
| FastAPI AI | http://127.0.0.1:8000 |

AI 서버에는 현재 CORS가 없으므로 Vite의 `/ai-api` 프록시를 사용합니다. `vite.config.js`에서 해당 접두사를 제거하고 8000으로 전달합니다. 개인 AI 포트가 다르면 이 target도 변경합니다.

`.env.local` 실제 연결 설정:

```dotenv
VITE_AGENT_MODE=api
VITE_AGENT_ENDPOINT=/ai-api/api/v1/chat/stream
```

설정을 바꾸면 개발 서버를 재시작합니다. `GET http://127.0.0.1:8000/ready`는 모델 호출 없이 준비 상태를 확인하지만, 실제 모델 가용성을 보장하지는 않습니다. AI 서버의 모델·DB·API 키는 AI 담당자가 관리합니다. 개발 검증은 서버의 `OPENAI_MODEL=gpt-4o-mini`만 사용합니다. 키는 `VITE_*`에 넣지 않습니다.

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

질문은 공백 제거 후 1~4000자입니다. `conversation_id`, `messages`, `context`는 **보내지 않습니다**. 서버가 추가 필드를 거부합니다. 화면의 대화 이력과 필터는 서버에 자동 반영되지 않으며 후속 질문의 문맥도 저장하지 않습니다. 필요한 GPU 모델·조건은 질문에 명시합니다. 추천 질문은 모델명을 포함하여 그대로 보냅니다.

## SSE 처리

`eventsource-parser` 4.1.3과 `TextDecoderStream`을 사용해 분할 한글·CRLF·복수 프레임·ping 주석을 처리합니다. 재연결·요청 재개는 구현하지 않습니다.

| 이벤트 | 프론트 동작 |
|---|---|
| status | 접수·분석·조회·조건 확인·근거 확인·답변 생성 안내 |
| delta | 해당 요청의 assistant 메시지 한 개에 문자열 누적 |
| result | 누적 내용을 answer로 교체하고 data 원문 보관. 답변 중복 추가 금지 |
| error | 실패 정보 보관. 부분 텍스트는 미완성으로 표시 |
| done | completed/failed 확인 후 로딩 종료. result 없는 성공은 거부 |

각 이벤트의 `schema_version=1`, 요청 ID 일치, 순번(1부터), SSE id(`request_id:sequence`)와 이벤트별 필드를 검사합니다. `done` 없는 EOF·HTTP 오류·JSON 오류·잘못된 이벤트는 성공 처리하지 않습니다.

- `needs_details`, `insufficient_collected_evidence`도 정상 답변입니다.
- 가격 문자열·범위·시작가 문구·null은 변환하거나 재계산하지 않고 `message.evidence`에 보관합니다.
- 출처는 `data.rows`의 source_url/provider/product/fetched_at에서 변환하며 HTTP/HTTPS만 허용합니다.
- 답변은 `react-markdown`과 `remark-gfm`으로 굵은 글씨·목록·표·링크를 표시합니다. raw HTML은 생략하고 `dangerouslySetInnerHTML`은 사용하지 않습니다. 표는 말풍선 내부에서 가로 스크롤하며 외부 링크는 새 탭으로 엽니다.
- 기존 보내기 버튼은 생성 중 같은 크기의 중단 버튼으로 바뀝니다. 실패 시 기존 오류 영역의 다시 시도 버튼으로만 재전송합니다.
- 취소·실패·완료·화면 해제 시 요청을 정리하며 오래된 요청이 새 요청 상태를 지우지 않습니다.
- 서버 기본 제한 60초보다 긴 75초 클라이언트 전체 제한을 적용합니다.

## 코드 위치

- `services/agentStream.js`: 전송·SSE 해석·이벤트 검증·시간제한·출처 변환
- `services/agentApi.js`: 실제/데모 선택. 실제 API에는 질문만 전달
- `hooks/useAgentChat.js`: 요청별 메시지 ID, 상태·부분 답변·중단·재시도
- `components/AgentChat.jsx`: 기존 디자인에 상태 동작 연결
- `services/apiResponse.js`: Spring JSON 공통 응답 전용 (AI SSE에 사용하지 않음)

## 데모와 실제 검증 범위

명시적으로 `VITE_AGENT_MODE=demo`이면 기존 데모를 사용합니다. 모드 생략 시 endpoint가 있으면 API, 없으면 데모입니다. `api` 모드에서 실패해도 데모로 대체하지 않습니다. 로컬은 `.env.local`에서 API 모드로 설정했습니다. 공개 시안은 배포용 AI 주소가 확정되기 전까지 데모 모드를 유지합니다. `.env.local`과 서버 API 키는 저장소·공개 빌드에 포함하지 않습니다.

2026-11-10 작업 시 AI 8000·Spring 8080 서버에 접속되지 않아 실제 모델 호출과 DB 연결은 검증하지 못했습니다. 실서버 연동 완료로 간주하지 않습니다. 가짜 SSE로 무과금 자동 테스트를 수행했습니다. 별도 Vite 3001 + 가짜 AI 8000으로 브라우저에서 프록시·최종 답변·추천 질문 숨김·중단·중단 후 재전송도 확인했습니다. 실제 모델 호출·DB 근거 품질 검증은 포함하지 않습니다.

```sh
node --test tests/*.test.mjs
npm run build
```

실연결 확인: AI 서버 ready → 위 환경변수 → Vite 재시작 → 소수 질문으로 부분 답변·최종 답변·출처 → 중단 후 새 질문 → 오류 확인 순서로 진행합니다.

## 실제 연결 확인 (2026-11-11)

로컬 Vite 3000 → `/ai-api` → FastAPI 8000 경로로 실제 모델 답변의 SSE 완료를 확인했습니다. DB의 가격 관측값이 0건인 상태에서 `insufficient_collected_evidence` 답변이 정상 반환됐습니다. 가격 표본이 있는 답변·출처의 실제 품질과 공개 배포 연결은 별도 확인이 필요합니다.

입력은 Enter로 전송하고 Shift+Enter로 줄바꿈합니다. 한글 조합 중 Enter는 전송하지 않습니다. 전송 버튼은 원형 종이비행기이며 입력 전에도 색상을 유지하되 빈 메시지는 전송하지 않습니다.
