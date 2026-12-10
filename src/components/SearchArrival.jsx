import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

// Landing plays the flight; a home reload only pops the icon.
export default function SearchArrival({ onDone, skipFlight = false }) {
  const surface = useRef(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let stopped = false, dispose;
    const finish = () => { if (!stopped) done.current?.(); };
    if (motion.matches) { finish(); return; }
    import('../utils/searchArrival.js').then(({ createSearchArrival }) => {
      if (!stopped) dispose = createSearchArrival(surface.current, finish, { skipFlight });
    }).catch(finish);
    motion.addEventListener('change', finish);
    return () => { stopped = true; motion.removeEventListener('change', finish); dispose?.(); };
  }, [skipFlight]);
  return createPortal(<canvas ref={surface} className="search-arrival-scene" data-arrival={skipFlight ? 'settle' : 'flight'} aria-hidden="true" />, document.body);
}
