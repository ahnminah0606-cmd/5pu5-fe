import { useEffect, useRef, useState } from 'react';
import './report-mascot.css';

export default function ReportMascot() {
  const canvas = useRef(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    let stopped = false, dispose;
    import('../utils/reportMascot.js').then(({ createReportMascot }) => {
      if (!stopped) dispose = createReportMascot(canvas.current, () => setUnavailable(true));
    }).catch(() => { if (!stopped) setUnavailable(true); });
    return () => { stopped = true; dispose?.(); };
  }, []);
  return unavailable ? null : <div className="report-mascot-stage" aria-hidden="true">
    <canvas ref={canvas} className="report-mascot-canvas" />
  </div>;
}
