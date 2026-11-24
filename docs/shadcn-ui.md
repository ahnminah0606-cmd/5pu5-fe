# 가격 화면의 shadcn/ui

2026-11-24 승인한 이미지 시안을 기준으로 현재 `codex/ui-evolution`에 적용했다.

- 공식 `shadcn` CLI의 `@shadcn` 레지스트리에서 Base UI 기반 `base-nova`의 Button, Card, Select, Checkbox, Toggle, ToggleGroup을 추가했다. JavaScript 프로젝트이므로 JSX를 사용한다.
- CLI 설정은 `components.json`, 경로 별칭은 `jsconfig.json`과 `vite.config.js`에 있다. 이후에는 `npx shadcn@latest info --json`으로 현재 부품을 확인하고, 업데이트 전에 `add --dry-run` / `--diff`를 사용한다.
- 스타일 출처와 라이선스는 [shadcn/ui](https://github.com/shadcn-ui/ui), `src/components/ui/LICENSE.md`다. 참고용 clone은 FE 저장소 밖의 `../shadcn-ui`이며 팀 저장소나 공개 산출물에 포함하지 않는다.

## 적용한 부분

- 가격 현황 계약 버튼과 사업자 계약 탭은 ToggleGroup, 시장 범례는 복수 선택 ToggleGroup이다.
- 조회 기간은 두 차트가 `PricePeriodPicker`를 공유한다. 단일 선택 그룹을 다시 눌러도 선택이 비지 않아 조회 조건을 유지한다.
- 시장 추이 약정기간은 Select이며 서버가 제공한 약정 목록을 그대로 쓴다. null/전체 전송 규칙은 기존 코드와 같다.
- 사업자 비교는 Checkbox로 바꾸고 기존 회사 선택·해제 함수를 사용한다. 일부 상품만 선택되면 indeterminate 상태를 지원한다.
- 분포·시장 추이·사업자 목록·선택 사업자 추이는 Card로 구성했다. Card의 `as` 확장은 기존 section 의미와 heading 수준을 유지하기 위한 것이다.
- 엑셀 다운로드는 Button의 outline 형태를 사용한다. 공개 빌드의 비활성화 조건은 유지한다.

## 기존 화면 보호

Tailwind v4는 theme와 utilities만 가져오고 Preflight는 사용하지 않는다. 공통 reset이나 새 폰트를 기존 화면에 덮어쓰지 않는다. `src/styles.css`의 semantic color는 기존 light/dark 테마 변수를 참조한다. `dashboard-ui.css`가 가격 화면의 부품 규격을 통일하고 모바일에서는 좁은 폭에 맞춰 그룹을 배치한다. Select의 Portal도 같은 테마를 사용한다.

기존 5PUS·사업자 로고, 데이터와 단위, 가격 집계·필터·즐겨찾기·추이·API 요청, SVG 그래프, Agent 및 원가계산은 유지한다. 이미지 시안의 가상 로고·수치·구성 개수는 복사하지 않는다. 현재 여백과 두 차트의 동일한 열 정렬도 유지한다.

## 확인

- 기존 Node 테스트 172개 통과, Vite 프로덕션 빌드 통과.
- 브라우저에서 계약 전환, 약정 변경, 기간 변경, 사업자 두 곳 선택과 비교 선 2개, 모든 시장 선 숨김 후 빈 축 유지 확인.
- 390px 모바일, 다크모드, 가로 넘침 없음 및 원가 화면의 SUIT 폰트 유지 확인.
- 공개 배포는 가격·Agent 데모 모드를 유지하며 API 주소를 비운 빌드만 사용한다. GitHub main/dev/fav 병합과는 별도다.
