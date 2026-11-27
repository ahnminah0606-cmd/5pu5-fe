import { useEffect, useState } from 'react';
import { favoriteOfferingKey } from '../utils/favoriteOfferings.js';
import { favoriteOrderStorageKey, moveFavoriteOrder, orderFavorites, parseFavoriteOrder } from '../utils/favoriteOrder.js';
const read = scope => { try { return parseFavoriteOrder(localStorage.getItem(favoriteOrderStorageKey(scope))); } catch { return []; } };

export default function useFavoriteOrder(items, scope = 'browser', ready = true) {
  const [saved, setSaved] = useState(() => ({ scope, keys: read(scope), error: false }));
  useEffect(() => {
    setSaved({ scope, keys: read(scope), error: false });
    const sync = event => { if (event.key === null || event.key === favoriteOrderStorageKey(scope)) setSaved({ scope, keys: read(scope), error: false }); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [scope]);
  const ordered = orderFavorites(items, saved.scope === scope ? saved.keys : []);
  const membership = JSON.stringify(items.map(favoriteOfferingKey).sort());
  useEffect(() => {
    if (!ready || saved.scope !== scope) return;
    // 정상 목록에서 해제한 키만 정리한다. 조회 중의 빈 목록으로 순서를 지우지 않는다.
    const present = new Set(items.map(favoriteOfferingKey));
    const keys = saved.keys.filter(key => present.has(key));
    if (keys.length === saved.keys.length) return;
    let error = false;
    try { localStorage.setItem(favoriteOrderStorageKey(scope), JSON.stringify(keys)); } catch { error = true; }
    setSaved({ scope, keys, error });
  }, [membership, ready, scope, saved.scope, saved.keys]);
  function move(source, target, visibleKeys) {
    if (!ready) return false;
    const next = moveFavoriteOrder(ordered, visibleKeys, source, target);
    if (next === ordered) return false;
    const keys = next.map(favoriteOfferingKey); let error = false;
    try { localStorage.setItem(favoriteOrderStorageKey(scope), JSON.stringify(keys)); } catch { error = true; }
    setSaved({ scope, keys, error });
    return true;
  }
  return { ordered, move, orderSaveError: saved.scope === scope && saved.error };
}
