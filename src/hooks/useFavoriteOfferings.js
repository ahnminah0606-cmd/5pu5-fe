// # 2026-11-16 | 상품 즐겨찾기는 브라우저에 보관하고 모델·필터·계약 전환과 재방문에도 유지
import { useEffect, useState } from 'react';
import { favoriteOfferingKey, favoriteOfferingsStorageKey, parseFavoriteOfferings, toggleFavoriteOffering } from '../utils/favoriteOfferings.js';

const readFavorites = () => {
  try { return parseFavoriteOfferings(localStorage.getItem(favoriteOfferingsStorageKey)); }
  catch { return []; }
};

export default function useFavoriteOfferings() {
  const [favorites, setFavorites] = useState(readFavorites);
  const [saveError, setSaveError] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem(favoriteOfferingsStorageKey, JSON.stringify(favorites));
      setSaveError(false);
    } catch { setSaveError(true); }
  }, [favorites]);
  useEffect(() => {
    const sync = event => {
      if (event.storageArea === localStorage && (event.key === favoriteOfferingsStorageKey || event.key === null)) setFavorites(readFavorites());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  return { favorites, saveError,
    isFavorite: offering => favorites.some(item => favoriteOfferingKey(item) === favoriteOfferingKey(offering)),
    toggleFavorite: offering => setFavorites(current => toggleFavoriteOffering(current, offering)) };
}
