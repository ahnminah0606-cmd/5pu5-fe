# Agent API 연동 안내

<!-- # 2026-11-09 | FE·BE·AI 담당자가 합의할 채팅 API 초안. 확정 명세가 아님 -->

## 연결 지점

- UI: `src/components/AgentChat.jsx`
- 대화 상태와 요청 관리: `src/hooks/useAgentChat.js`
- HTTP 요청과 응답 변환: `src/services/agentApi.js`
- `.env.example`을 참고해 `.env.local`에 `VITE_AGENT_ENDPOINT`를 설정하고 개발 서버를 재시작합니다.
- 예: `VITE_AGENT_ENDPOINT=http://localhost:8000/api/agent/chat`
- 프런트 환경 변수는 공개됩니다. 모델 API 키는 BE/AI 서버에서 관리합니다.
- 로컬 FE 주소는 `http://127.0.0.1:3000`입니다. 다른 출처의 서버는 해당 origin에 대해 CORS를 설정해야 합니다.

## 요청 제안: POST JSON

```json
{
  "message": "B300 최저가가 얼마야?",
  "conversation_id": null,
  "messages": [],
  "context": {
    "gpu_model": "B300",
    "billing_type": "on_demand",
    "contract_months": null,
    "region": "all",
    "provider": "all",
    "gpu_count_range": [1, 72],
    "memory_gb_range": null,
    "price_usd_per_gpu_hour_range": [0, 50]
  }
}
```

`messages`에는 이전에 성공한 대화만 `{ "role": "user" | "assistant", "content": "..." }`로 들어갑니다. 현재 질문은 `message`에 별도로 전달하며 중복 추가하지 않습니다. 선택 조건은 전송 시점의 상태입니다. 실패 시 입력은 유지되어 재전송할 수 있습니다.

## 응답 제안

```json
{
  "conversation_id": "서버에서 발급한 대화 ID",
  "answer": "DB에서 확인한 답변 텍스트",
  "sources": [
    {
      "title": "가격 출처",
      "url": "https://example.com/pricing",
      "fetched_at": "2026-11-09T02:00:00Z"
    }
  ]
}
```

`answer`는 필수입니다. 출처 URL은 HTTP/HTTPS만 화면에 표시하고 답변은 HTML 없이 일반 텍스트로 렌더링합니다. DB에서 확인할 수 없는 질문은 서버가 확인 불가 답변을 반환해야 합니다. UI는 가격이나 답변을 생성하지 않습니다.

## 현재 범위와 협의 사항

- JSON 단건 응답 기준이며 스트리밍은 아직 구현하지 않았습니다.
- 대화는 메모리에만 저장됩니다. 새로고침하면 초기화됩니다.
- 한 번에 한 요청만 전송하며 컴포넌트 해제 시 요청을 취소합니다.
- 가격 요약 탭과 상단 필터를 컨텍스트로 사용합니다. 회사 순위의 독립 탭과 그래프 기간은 아직 포함하지 않습니다.
- 필터 범위는 현재 UI의 임시 경계값입니다. 실제 데이터 범위와의 합의가 필요합니다.
- 담당자와 경로·필드·인증·오류 형식·타임아웃·스트리밍 여부를 확정한 후 서비스 파일에서 연결합니다.

## 데모 답변 (2026-11-10)

`VITE_AGENT_MODE=demo`이면 로컬 고정 데이터로 추천 질문에 답합니다. 생략 시 `VITE_AGENT_ENDPOINT`가 있으면 API, 없으면 데모입니다. 실제 연결은 `VITE_AGENT_MODE=api`로 고정하면 됩니다. API 오류를 데모로 대체하지 않습니다. 추천 질문 클릭은 즉시 전송합니다. 데모는 리전·GPU 수량·가격 범위의 상세 조건을 조회하지 않으며 실제 AI/SSE 구현이 아닙니다.
