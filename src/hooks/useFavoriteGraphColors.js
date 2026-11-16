// # 2026-11-16 | 가격은 저장하지 않고 상품별 임의 색상만 보관. 재방문·기간 전환 때 색 유지
import { useEffect, useState } from 'react';
import { assignFavoriteHues, validFavoriteHue } from '../utils/favoriteGraph.js';
const storageKey = '5pus-favorite-graph-colors-v1';
const readColors = () => {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '{}');
    if (!value || Array.isArray(value) || typeof value !== 'object') return {};
    return Object.fromEntries(Object.entries(value).filter(([, hue]) => validFavoriteHue(hue)));
  } catch { return {}; }
};
export default function useFavoriteGraphColors(favorites) {
  const keys = JSON.stringify(favorites.map(({ model, id }) => ({ model, id })));
  const [colors, setColors] = useState(() => assignFavoriteHues(readColors(), favorites));
  useEffect(() => { setColors(current => assignFavoriteHues(current, JSON.parse(keys))); }, [keys]);
  useEffect(() => { try { localStorage.setItem(storageKey, JSON.stringify(colors)); } catch { /* 저장 차단 시 현재 화면에서는 색 유지 */ } }, [colors]);
  return colors;
}
