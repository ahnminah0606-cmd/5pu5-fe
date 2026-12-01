import { useEffect, useState } from 'react';
import { parseRecentOfferings, recentOfferingsStorageKey, rememberOffering } from '../utils/recentOfferings.js';
const read = scope => {
  try { return scope ? parseRecentOfferings(localStorage.getItem(recentOfferingsStorageKey(scope))) : []; }
  catch { return []; }
};
export default function useRecentOfferings(scope) {
  const [saved, setSaved] = useState(() => ({ scope, items: read(scope), error: false }));
  useEffect(() => {
    setSaved({ scope, items: read(scope), error: false });
    const sync = event => {
      if (scope && (event.key === null || event.key === recentOfferingsStorageKey(scope))) setSaved({ scope, items: read(scope), error: false });
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [scope]);
  function remember(item) {
    if (!scope) return;
    setSaved(current => {
      const items = rememberOffering(current.scope === scope ? current.items : read(scope), item);
      let error = false;
      try { localStorage.setItem(recentOfferingsStorageKey(scope), JSON.stringify(items)); }
      catch { error = true; }
      return { scope, items, error };
    });
  }
  return { items: saved.scope === scope ? saved.items : [], remember, storageError: saved.scope === scope && saved.error };
}
