# 뉴스 키워드 알림 · UI 작업용 요약

<!-- 2026-12-09 | UI를 붙이는 사람용. 이 문서만 읽고 시작한다. API 세부는 BE docs/news-alert-api-contract.md -->

로그인한 사용자가 키워드(예: `B300`, `엔비디아`)를 저장해 두면, 그 단어가 들어간 새 기사가 들어올 때 BE가 알림을 만듭니다. BE 호출, 응답 검사, 로그인 만료, 계정 전환, 5분마다 안 읽은 수 다시 읽기는 이미 연결돼 있습니다. **UI 작업은 키워드 설정 화면과 종 알림을 어떻게 보여 줄지 정하는 일**입니다. 화면은 아직 하나도 없습니다.

## 열지 않아도 되는 파일

- `src/services/newsAlertApi.js`: BE API 6개 호출과 응답 검사
- `src/services/newsAlertStore.js`: 상태와 계정 전환 처리
- `tests/newsAlert*.test.mjs`

## UI에서 쓰는 hook

```jsx
import useNewsAlerts from '../hooks/useNewsAlerts.js';
const alerts = useNewsAlerts();
```

여러 컴포넌트에서 불러도 상태는 하나입니다. 마지막 컴포넌트가 사라지면 요청과 5분 갱신이 멈춥니다.

### 상태 값

| 값 | 모양 | 뜻 |
|---|---|---|
| `access` | `'off'` · `'signed-out'` · `'checking'` · `'ready'` | `off`면 이 배포에서 쓰지 않음(데모, 로그인 꺼짐). `ready`일 때만 BE를 부름 |
| `settings` | `{ enabled, keywords }` 또는 `null` | `null`은 아직 못 불러옴. 저장한 적 없으면 `{ enabled: true, keywords: [] }` |
| `settingsStatus`, `settingsError` | `'idle'·'loading'·'ready'·'error'`, 문구 | 설정 불러오기 |
| `saving`, `saveError` | 참·거짓, 문구 | 저장 중이면 다음 저장을 받지 않음(버튼 비활성화용) |
| `fieldError` | `{ field, message }` 또는 `null` | 어느 칸이 틀렸는지. `field`는 `keywords`, `keywords[2]`, `enabled` |
| `unreadCount` | 숫자 또는 `null` | `null`은 모름·쓸 수 없음, `0`은 안 읽은 알림 없음. 배지는 숫자일 때만 |
| `hasUnread` | 참·거짓 | `unreadCount > 0` |
| `unreadStatus`, `unreadError` | `'idle'·'loading'·'refreshing'·'ready'·'error'`, 문구 | `refreshing`은 이미 숫자가 있고 다시 읽는 중 |
| `notifications` | 아래 알림 배열 | 종을 열었을 때 목록 |
| `nextBeforeId` | 숫자 또는 `null` | `null`이면 마지막 쪽(더 보기 버튼 숨김) |
| `listStatus`, `listError`, `loadingMore` | 상태, 문구, 참·거짓 | 첫 쪽 불러오기, 다음 쪽 불러오기 |
| `markingIds`, `actionError` | 처리 중인 알림 번호 배열(모두 읽음은 `'all'`), 문구 | 읽음 처리 |

알림 한 건:

```js
{ id: 31, type: 'news_keyword', createdAt: '2026-12-09T09:10:00+09:00', read: false, keywords: ['B300'],
  article: { id: '512', title: '기사 제목', source: '매체명', url: 'https://…', date: '2026-12-07' /* 발행일, 모르면 null */ } }
```

`article`은 뉴스 목록(`newsArticles.js`)과 같은 이름(`source`, `date`)을 씁니다. 제목과 매체명은 밖에서 수집한 글이라 HTML로 넣지 말고 글자로만 그립니다.

### 함수

모두 Promise를 돌려주고, 성공하면 `true`(또는 값), 막히거나 실패하면 `false`(또는 `null`)입니다. 오류는 위 상태 값에 들어가므로 `try/catch`가 필요 없습니다.

| 함수 | 하는 일 |
|---|---|
| `addKeyword(text)` | 키워드 하나 더해 저장. 앞뒤 공백은 지움. 틀리면 서버를 부르지 않고 `fieldError`만 채움 |
| `removeKeyword(text)` | 키워드 하나 빼고 저장 |
| `setEnabled(boolean)` | 알림 켜기·끄기 저장. 꺼도 키워드와 이미 받은 알림은 남음 |
| `saveSettings({ enabled, keywords })` | 설정 전체 저장(순서 바꾸기 등) |
| `loadSettings()`, `refreshUnread()` | 다시 불러오기(오류 뒤 다시 시도 버튼용). 로그인하면 둘 다 자동으로 한 번 부름 |
| `loadNotifications()` | 첫 쪽 20건. 종을 열 때 부름. 배지 숫자도 함께 맞춤 |
| `loadMoreNotifications()` | 다음 쪽 이어 붙이기 |
| `markRead(id)` | 알림 하나 읽음. 알림을 눌러 원문을 새 탭으로 열 때 부름. 이미 지워진 알림(404)은 목록에서 빼고 배지를 다시 읽음 |
| `markAllRead()` | 모두 읽음 |
| `clearErrors()` | `saveError`, `fieldError`, `actionError` 지우기(입력을 고칠 때) |

키워드 규칙(BE와 같음): 10개까지, 앞뒤 공백을 뺀 2~30자, 대소문자만 다른 중복 불가(`B300`과 `b300`), 줄바꿈·제어 문자 불가. 화면에 미리 보여 줄 숫자는 `NEWS_ALERT_RULES`(`newsAlertApi.js`)에 있습니다.

## 화면에서 정할 것

1. **설정 화면 위치:** 내 계정 메뉴, 뉴스 화면 안, 종 패널 안 등.
2. **종 알림을 어떻게 바꿀지:** 지금 `NewsBell.jsx`는 "처음 접속한 뒤 들어온 새 기사"를 브라우저에 기억하는 방식입니다(`useNewsFeed`). 로그인하면 이 hook의 `unreadCount`·`notifications`로 바꿀지, 두 가지를 함께 둘지 정해야 합니다. 로그인하지 않은 사람은 `access`가 `signed-out`이라 BE 알림을 쓸 수 없습니다.
3. **키워드 미리 보기(선택):** BE가 `GET /api/v1/news?q=키워드`와 같은 기준으로 맞추므로, 저장 전에 걸릴 기사를 보여 줄 수 있습니다. 이 요청은 아직 FE에 없습니다.

## 알아 둘 동작

- 켜진 채 저장하면 BE가 그 자리에서 최근 3일 기사와 맞춰 봅니다. hook이 저장 뒤 배지를 바로 다시 읽으므로 화면은 따로 할 일이 없습니다.
- 키워드는 기사 제목·매체명에서 찾습니다. 모델 필터보다 넓어서, 2026-12-09 운영 기사 50건 기준 `B300`은 18건(모델 필터 9건), `엔비디아`는 37건이 걸렸습니다. 처음 저장할 때 알림이 한꺼번에 생길 수 있습니다.
- 다시 켜면 꺼 둔 동안 들어온 기사는 알리지 않습니다. 같은 기사는 한 사람에게 한 번만 알립니다.
- 로그인 만료(401)는 한 번 갱신해 다시 보내고, 그래도 안 되면 로그인 창을 띄우는 기존 흐름(`authSession.invalidate`)을 탑니다.
- 데모 사이트(`newsDataMode`가 `demo`)와 로그인 꺼진 배포에서는 `access: 'off'`라 BE를 부르지 않습니다.

## 실제 연동 확인 순서(UI를 붙인 뒤)

로컬 `npm run dev`(운영 BE 프록시)나 배포 사이트에서 로그인한 뒤:

1. 설정을 열면 `GET /api/v1/me/news-alerts`가 200, 처음이면 키워드가 비어 있음
2. `B300`을 더하면 `PUT` 200 뒤 `GET …/unread-count`가 다시 불리고 배지 숫자가 생김
3. 종을 열면 `GET /api/v1/me/notifications?limit=20`, 기사 제목에 `B300`이 들어 있음
4. 알림 하나를 누르면 원문이 새 탭으로 열리고 `POST …/{id}/read` 뒤 배지가 하나 줄어듦
5. 로그아웃하면 배지와 목록이 바로 사라짐

시험용 키워드는 실제 계정 설정을 바꾸므로 확인 뒤 지우거나 꺼 둡니다.
