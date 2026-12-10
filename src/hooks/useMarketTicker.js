import { useEffect, useState } from 'react';

export const marketTickerInterval = 4000;

export default function useMarketTicker(models, selectedModel, active) {
  const modelKey = JSON.stringify(models);
  const [current, setCurrent] = useState(selectedModel);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    setCurrent(models.includes(selectedModel) ? selectedModel : models[0]);
  }, [modelKey, selectedModel]);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(media.matches);
    update(); media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  function next() {
    setCurrent(previous => models[(models.indexOf(previous) + 1) % models.length]);
  }
  useEffect(() => {
    if (!active || !playing || hovered || focused || reducedMotion || models.length < 2) return;
    const timer = window.setInterval(() => { if (!document.hidden) next(); }, marketTickerInterval);
    return () => window.clearInterval(timer);
  }, [active, playing, hovered, focused, reducedMotion, modelKey]);
  return { current: models.includes(current) ? current : models[0], next, playing, reducedMotion,
    toggle: () => setPlaying(value => !value), setHovered, setFocused };
}
