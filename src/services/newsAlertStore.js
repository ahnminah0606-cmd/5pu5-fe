// 2026-12-09 | 뉴스 키워드 알림 상태. 화면 없이 설정·안 읽은 수·알림 목록·읽음 처리를 한곳에서 맞춘다.
// 로그인 계정이 바뀌면(로그아웃, 다른 계정, 토큰 만료) 대기 중인 요청 결과를 버리고 처음 상태로 돌린다.
import { checkNewsAlertKeywords } from './newsAlertApi.js';

const aborted = error => error?.name === 'AbortError';
const fieldError = error => {
  const detail = Array.isArray(error?.details) ? error.details.find(item => item && typeof item.field === 'string') : null;
  return error?.code === 'INVALID_INPUT' && detail ? { field: detail.field, message: detail.reason || error.message } : null;
};

export const NEWS_ALERT_POLL_MS = 5 * 60 * 1000;

const initialState = available => ({
  // 'off': 이 배포에서 쓰지 않음(데모·인증 꺼짐), 'signed-out': 로그인 전, 'checking': 로그인 확인 중, 'ready': 로그인됨
  access: available,
  accountKey: null,
  settings: null, settingsStatus: 'idle', settingsError: '',
  saving: false, saveError: '', fieldError: null,
  // null은 "아직 모름 또는 쓸 수 없음", 0은 "안 읽은 알림 없음"이다.
  unreadCount: null, unreadStatus: 'idle', unreadError: '',
  notifications: [], nextBeforeId: null, listStatus: 'idle', listError: '', loadingMore: false,
  markingIds: [], actionError: '',
});

export function createNewsAlertStore({ api, auth, enabled = true, pollMs = NEWS_ALERT_POLL_MS,
  every = setInterval, cancel = clearInterval, visible = () => globalThis.document?.visibilityState !== 'hidden' } = {}) {
  let state = initialState(enabled ? 'signed-out' : 'off');
  let generation = 0, identity = '', unsubscribe = null, timer = 0, users = 0;
  let readRevision = 0, unreadRequest = 0, readQueue = Promise.resolve();
  const controllers = new Set();
  const listeners = new Set();
  const emit = patch => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };

  // 현재 계정에서 시작한 요청만 결과를 반영한다.
  async function run(task) {
    const version = generation, controller = new AbortController();
    controllers.add(controller);
    try { return { value: await task(controller.signal), current: () => version === generation }; }
    catch (error) { return { error, current: () => version === generation && !aborted(error) }; }
    finally { controllers.delete(controller); }
  }
  const ready = () => state.access === 'ready';

  // 읽음 POST는 직렬화한다. 늦게 도착한 예전 배지/목록 GET이 성공한 읽음 처리를 되돌리지 않게 한다.
  async function changeReadStatus(task) {
    readRevision++; unreadRequest++;
    const result = await run(signal => {
      const pending = readQueue.then(() => { signal.throwIfAborted(); return task(signal); });
      readQueue = pending.catch(() => {});
      return pending;
    });
    if (result.current()) { readRevision++; unreadRequest++; }
    return result;
  }

  async function refreshUnread() {
    if (!ready() || state.markingIds.length) return null;
    const revision = readRevision, request = ++unreadRequest;
    emit({ unreadStatus: state.unreadCount === null ? 'loading' : 'refreshing', unreadError: '' });
    const result = await run(signal => api.getUnreadCount(signal));
    if (!result.current() || revision !== readRevision || request !== unreadRequest || state.markingIds.length) return null;
    if (result.error) { emit({ unreadStatus: 'error', unreadError: result.error.message }); return null; }
    emit({ unreadCount: result.value, unreadStatus: 'ready' });
    return result.value;
  }

  async function loadSettings() {
    if (!ready()) return null;
    emit({ settingsStatus: 'loading', settingsError: '' });
    const result = await run(signal => api.getSettings(signal));
    if (!result.current()) return null;
    if (result.error) { emit({ settingsStatus: 'error', settingsError: result.error.message }); return null; }
    emit({ settings: result.value, settingsStatus: 'ready' });
    return result.value;
  }

  // 설정은 통째로 바뀐다. 저장 중에는 다음 저장을 받지 않아 순서가 뒤바뀌지 않게 한다.
  async function saveSettings(next) {
    if (!ready() || state.saving) return false;
    const checked = checkNewsAlertKeywords(next?.keywords);
    if (typeof next?.enabled !== 'boolean') { emit({ fieldError: { field: 'enabled', message: '필수 입력값입니다.' }, saveError: '' }); return false; }
    if (checked.error) { emit({ fieldError: checked.error, saveError: '' }); return false; }
    emit({ saving: true, saveError: '', fieldError: null });
    const result = await run(signal => api.saveSettings({ enabled: next.enabled, keywords: checked.keywords }, signal));
    if (!result.current()) return false;
    if (result.error) {
      emit({ saving: false, saveError: result.error.message, fieldError: fieldError(result.error) });
      return false;
    }
    emit({ saving: false, settings: result.value, settingsStatus: 'ready' });
    // 켜진 채 저장하면 BE가 그 자리에서 기사와 맞춰 보므로 배지를 바로 다시 읽는다(계약 3절).
    void refreshUnread();
    return true;
  }
  const withSettings = change => {
    if (!ready()) return Promise.resolve(false);
    if (!state.settings) { emit({ saveError: '알림 설정을 먼저 불러와 주세요.' }); return Promise.resolve(false); }
    return saveSettings(change(state.settings));
  };

  async function loadNotifications({ more = false } = {}) {
    if (!ready() || state.loadingMore || state.listStatus === 'loading') return false;
    if (more && state.nextBeforeId === null) return false;
    emit(more ? { loadingMore: true, listError: '' } : { listStatus: 'loading', listError: '' });
    const beforeId = more ? state.nextBeforeId : null;
    const result = await run(async signal => {
      for (;;) {
        await readQueue;
        signal.throwIfAborted();
        const revision = readRevision, request = ++unreadRequest;
        const page = await api.listNotifications({ beforeId }, signal);
        signal.throwIfAborted();
        // 조회 도중 읽음이 바뀌었으면 같은 쪽만 다시 읽는다. 오래된 read:false와 배지는 버린다.
        if (revision === readRevision && !state.markingIds.length) return { page, request };
      }
    });
    if (!result.current()) return false;
    if (result.error) { emit(more ? { loadingMore: false, listError: result.error.message } : { listStatus: 'error', listError: result.error.message }); return false; }
    const { page, request } = result.value;
    const seen = new Set(more ? state.notifications.map(item => item.id) : []);
    const notifications = more ? [...state.notifications, ...page.notifications.filter(item => !seen.has(item.id))] : page.notifications;
    emit({ notifications, nextBeforeId: page.nextBeforeId,
      ...(request === unreadRequest ? { unreadCount: page.unreadCount, unreadStatus: 'ready' } : {}),
      listStatus: 'ready', loadingMore: false });
    return true;
  }

  async function markRead(id) {
    if (!ready() || state.markingIds.includes(id)) return false;
    emit({ markingIds: [...state.markingIds, id], actionError: '' });
    const result = await changeReadStatus(signal => api.markRead(id, signal));
    if (!result.current()) return false;
    const markingIds = state.markingIds.filter(value => value !== id);
    if (result.error) {
      // 404는 남의 알림이거나 이미 사라진 알림이다(계약 7절). 목록에서 빼고 배지를 다시 맞춘다.
      if (result.error.status === 404) {
        emit({ markingIds, notifications: state.notifications.filter(item => item.id !== id) });
        void refreshUnread();
      } else {
        emit({ markingIds, actionError: result.error.message });
        if (!markingIds.length) void refreshUnread();
      }
      return false;
    }
    emit({ markingIds, unreadCount: result.value, unreadStatus: 'ready', notifications: state.notifications.map(item => item.id === id ? { ...item, read: true } : item) });
    return true;
  }

  async function markAllRead() {
    if (!ready() || state.markingIds.includes('all')) return false;
    emit({ markingIds: [...state.markingIds, 'all'], actionError: '' });
    const result = await changeReadStatus(signal => api.markAllRead(signal));
    if (!result.current()) return false;
    const markingIds = state.markingIds.filter(value => value !== 'all');
    if (result.error) {
      emit({ markingIds, actionError: result.error.message });
      if (!markingIds.length) void refreshUnread();
      return false;
    }
    emit({ markingIds, unreadCount: result.value, unreadStatus: 'ready', notifications: state.notifications.map(item => ({ ...item, read: true })) });
    return true;
  }

  function connect() {
    const session = auth?.getSnapshot();
    const access = !enabled ? 'off' : session?.status === 'signed-in' ? 'ready'
      : ['checking', 'restore-error', 'loading'].includes(session?.status) ? 'checking' : 'signed-out';
    const key = access === 'ready' ? `ready:${session.user?.user_id}:${session.revision}` : access;
    if (key === identity) return;
    identity = key; generation++; readRevision++; unreadRequest++; readQueue = Promise.resolve();
    controllers.forEach(controller => controller.abort()); controllers.clear();
    state = { ...initialState(access), accountKey: access === 'ready' ? key : null }; listeners.forEach(fn => fn());
    if (access === 'ready') { void refreshUnread(); void loadSettings(); }
  }

  return {
    getSnapshot: () => state,
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    // 여러 화면이 같이 써도 마지막 화면이 닫힐 때만 멈춘다. 반환값을 부르면 사용을 끝낸다.
    start: () => {
      users++;
      if (users === 1) {
        identity = ''; unsubscribe = auth?.subscribe(connect) || (() => {}); connect();
        if (pollMs > 0) timer = every(() => { if (visible()) void refreshUnread(); }, pollMs);
      }
      let released = false;
      return () => {
        if (released) return; released = true; users--;
        if (users > 0) return;
        generation++; controllers.forEach(controller => controller.abort()); controllers.clear();
        unsubscribe?.(); unsubscribe = null; cancel(timer); timer = 0; identity = '';
      };
    },
    refreshUnread, loadSettings, saveSettings, loadNotifications,
    loadMoreNotifications: () => loadNotifications({ more: true }),
    addKeyword: keyword => withSettings(current => ({ ...current, keywords: [...current.keywords, keyword] })),
    removeKeyword: keyword => withSettings(current => ({ ...current, keywords: current.keywords.filter(value => value !== keyword) })),
    setEnabled: value => withSettings(current => ({ ...current, enabled: value })),
    markRead, markAllRead,
    clearErrors: () => emit({ saveError: '', fieldError: null, actionError: '' }),
  };
}
