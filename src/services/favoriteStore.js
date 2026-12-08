import { favoriteOfferingKey, favoriteOfferingsStorageKey, parseFavoriteOfferings, toggleFavoriteOffering } from '../utils/favoriteOfferings.js';
const missingError = error => error.status === 404 && error.code === 'RESOURCE_NOT_FOUND';
const limitError = error => error.status === 400 && error.code === 'INVALID_INPUT' && error.details?.some(item => item.field === 'offering_id');

// 서버 목록은 메모리에만 둔다. 계정/세션 전환은 모든 대기 요청과 표시를 즉시 무효화한다.
export function createFavoriteStore({ api, auth, enabled = true, storage = () => globalThis.localStorage } = {}) {
  let state = { favorites: [], storageMode: 'browser', status: 'local', busy: false, saveError: false, error: '', notice: '', canRemoveOnError: false };
  let local = [], generation = 0, active = null, unsubscribe = null, identity = '', skipped = 0, migrated = 0;
  const listeners = new Set();
  const emit = patch => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };
  const readLocal = () => { try { return parseFavoriteOfferings(storage()?.getItem(favoriteOfferingsStorageKey)); } catch { return local; } };
  function persist(items) {
    const target = storage(); if (!target) throw new Error('브라우저 저장을 사용할 수 없어요.');
    target.setItem(favoriteOfferingsStorageKey, JSON.stringify(items)); local = items;
  }
  const current = (version, signal) => version === generation && !signal.aborted;
  const summary = () => [migrated ? `브라우저 즐겨찾기 ${migrated}개를 계정에 옮겼어요.` : '', skipped ? `존재하지 않는 상품 ${skipped}개는 건너뛰었어요.` : ''].filter(Boolean).join(' ');
  async function sync() {
    if (state.storageMode !== 'server' || state.busy) return;
    active?.abort(); active = new AbortController(); const { signal } = active, version = generation;
    emit({ status: 'loading', busy: true, error: '', notice: summary() });
    try {
      let favorites = await api.list(signal);
      if (!current(version, signal)) return;
      emit({ favorites, status: 'syncing' });
      local = readLocal();
      // 저장이 막혔다면 이전을 시작하지 않는다. 성공 항목을 제거할 수 있어야 재추가를 막을 수 있다.
      if (local.length) { try { persist(local); } catch { throw new Error('브라우저 목록을 정리할 수 없어 계정으로 옮기지 않았어요. 브라우저 저장 허용 후 다시 시도해 주세요.'); } }
      for (const item of [...local]) {
        let missing = false, saved;
        try { saved = await api.add(item.id, signal); }
        catch (error) {
          if (!current(version, signal)) return;
          if (missingError(error)) missing = true;
          else if (limitError(error)) throw Object.assign(new Error('즐겨찾기는 계정당 100개까지예요. 남은 브라우저 목록은 보관했어요. 서버 항목을 해제한 뒤 이전을 다시 시도해 주세요.'), { favoriteLimit: true });
          else throw error;
        }
        if (!current(version, signal)) return;
        if (missing) skipped++; else {
          migrated++; favorites = [saved, ...favorites.filter(value => value.id !== saved.id)];
          emit({ favorites });
        }
        try { persist(local.filter(value => favoriteOfferingKey(value) !== favoriteOfferingKey(item))); }
        catch { throw new Error('계정 저장은 됐지만 브라우저 목록 정리에 실패했어요. 저장 허용 후 다시 확인해 주세요.'); }
      }
      favorites = await api.list(signal);
      if (current(version, signal)) emit({ favorites, status: 'ready', busy: false, saveError: false, error: '', notice: summary() });
    } catch (error) {
      if (current(version, signal)) emit({ status: 'error', busy: false, error: error.message, notice: summary(), canRemoveOnError: error.favoriteLimit === true });
    }
  }
  function connect() {
    const session = auth?.getSnapshot();
    const server = enabled && session?.status === 'signed-in';
    const checking = enabled && ['checking', 'restore-error', 'loading'].includes(session?.status);
    const key = server ? `server:${session.user.user_id}:${session.revision}` : checking ? 'checking' : 'browser';
    if (key === identity) return;
    identity = key; generation++; active?.abort(); active = null; skipped = 0; migrated = 0;
    local = readLocal();
    emit({ favorites: server || checking ? [] : local, storageMode: server ? 'server' : checking ? 'checking' : 'browser',
      status: server || checking ? 'loading' : 'local', busy: false, error: '', notice: '', saveError: false, canRemoveOnError: false });
    if (server) void sync();
  }
  async function toggleFavorite(item) {
    if (state.busy || state.storageMode === 'checking' || ['loading', 'syncing'].includes(state.status)) return;
    if (state.storageMode === 'browser') {
      const next = toggleFavoriteOffering(local, item); local = next;
      try { persist(next); emit({ favorites: next, saveError: false }); }
      catch { emit({ favorites: next, saveError: true }); }
      return;
    }
    // 이전이 100개 제한에 걸려도 서버 항목을 해제해 자리를 만들 수 있다.
    const exists = state.favorites.some(value => value.id === item.id);
    if (state.status === 'error' && (!exists || !state.canRemoveOnError)) return;
    const version = generation; active = new AbortController(); const { signal } = active;
    emit({ busy: true, error: '' });
    try {
      if (exists) {
        await api.remove(item.id, signal);
        if (current(version, signal)) emit({ favorites: state.favorites.filter(value => value.id !== item.id), busy: false, status: local.length ? 'error' : 'ready', canRemoveOnError: local.length > 0, error: local.length ? '브라우저 목록 이전을 다시 시도해 주세요.' : '' });
      } else {
        const saved = await api.add(item.id, signal);
        if (current(version, signal)) emit({ favorites: [saved, ...state.favorites.filter(value => value.id !== saved.id)], busy: false, status: 'ready' });
      }
    } catch (error) {
      if (current(version, signal)) emit({ busy: false, status: 'error', canRemoveOnError: limitError(error), error: limitError(error) ? '즐겨찾기는 계정당 100개까지예요.' : missingError(error) ? '존재하지 않는 상품은 즐겨찾기에 추가할 수 없어요.' : error.message });
    }
  }
  // 2026-12-08 | AI 화면 동작(set_favorites)용. 토글이 아니라 원하는 상태로 맞추고, 이미 그 상태면 건너뛴다.
  // 기존 저장 경로(브라우저 또는 계정 API)를 그대로 쓰고, 반영되지 않으면 이유와 함께 실패를 알린다.
  async function setFavorite(item, favorite) {
    const has = () => state.storageMode === 'server' ? state.favorites.some(value => value.id === item.id)
      : state.favorites.some(value => favoriteOfferingKey(value) === favoriteOfferingKey(item));
    if (has() === favorite) return 'unchanged';
    if (state.busy || state.storageMode === 'checking' || ['loading', 'syncing'].includes(state.status)) throw new Error('즐겨찾기를 불러오는 중이에요. 잠시 뒤 다시 요청해 주세요.');
    await toggleFavorite(item);
    if (has() !== favorite) throw new Error(state.error || '즐겨찾기를 바꾸지 못했어요.');
    return 'changed';
  }
  return {
    getSnapshot: () => state, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    start: () => { if (unsubscribe) return; identity = ''; unsubscribe = auth?.subscribe(connect) || (() => {}); connect(); },
    stop: () => { generation++; active?.abort(); unsubscribe?.(); unsubscribe = null; identity = ''; },
    refresh: sync, toggleFavorite, setFavorite,
    storageChanged: () => { local = readLocal(); if (state.storageMode === 'browser') emit({ favorites: local }); },
  };
}
