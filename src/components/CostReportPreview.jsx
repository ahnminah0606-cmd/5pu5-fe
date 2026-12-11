import { useEffect, useRef, useState } from 'react';

// 같은 보고서 내용을 A4 너비에서 측정해 문단·표 단위로 미리보기 쪽을 나눈다.
export default function CostReportPreview({ children }) {
  const source = useRef(null), spread = useRef(null);
  const [pages, setPages] = useState([]);
  const [spreadIndex, setSpreadIndex] = useState(0);
  useEffect(() => {
    let stopped = false;
    function paginate() {
      if (stopped || !source.current) return;
      const article = source.current.querySelector('.cost-report-sheet');
      if (!article) return;
      const height = 970;
      const buckets = [[]];
      let used = 0;
      const append = node => {
        const style = getComputedStyle(node);
        const size = node.getBoundingClientRect().height + parseFloat(style.marginTop || 0) + parseFloat(style.marginBottom || 0);
        if (used && used + size > height) { buckets.push([]); used = 0; }
        buckets.at(-1).push(node.outerHTML);
        used += size;
      };
      for (const node of article.children) {
        // 긴 두 열은 각각의 절로 나눠 다음 쪽에도 온전히 표시한다.
        if (node.classList.contains('cost-report-two-columns') && node.getBoundingClientRect().height > height) {
          for (const section of node.children) append(section);
        } else append(node);
      }
      setPages(buckets.map(parts => parts.join('')));
      setSpreadIndex(0);
    }
    paginate();
    document.fonts?.ready.then(paginate);
    const observer = new ResizeObserver(paginate);
    if (source.current) observer.observe(source.current);
    return () => { stopped = true; observer.disconnect(); };
  }, [children]);
  useEffect(() => {
    const host = spread.current;
    if (!host) return;
    const fit = () => {
      const count = Math.max(1, host.querySelectorAll('.cost-report-preview-page').length);
      const availableWidth = Math.max(1, (host.clientWidth - 32 - 16 * (count - 1)) / count);
      const width = host.closest('.is-full-view') ? availableWidth : Math.min(794, availableWidth);
      host.style.setProperty('--report-visible-pages', String(count));
      host.style.setProperty('--report-page-width', `${width}px`);
      host.style.setProperty('--report-preview-scale', String(width / 794));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    window.addEventListener('resize', fit);
    document.addEventListener('fullscreenchange', fit);
    fit();
    return () => { observer.disconnect(); window.removeEventListener('resize', fit); document.removeEventListener('fullscreenchange', fit); };
  }, [pages, spreadIndex]);
  return <>
    <div ref={source} className="cost-report-measure" aria-hidden="true" inert>{children}</div>
    {pages.length > 0 && <div className="cost-report-spread-controls"><button type="button" aria-label="이전 두 쪽" disabled={spreadIndex === 0} onClick={() => setSpreadIndex(value => Math.max(0,value - 2))}>‹</button><span>{spreadIndex + 1}–{Math.min(spreadIndex + 2,pages.length)} / {pages.length}쪽</span><button type="button" aria-label="다음 두 쪽" disabled={spreadIndex + 2 >= pages.length} onClick={() => setSpreadIndex(value => value + 2)}>›</button></div>}
    <div ref={spread} className="cost-report-spread" aria-label="보고서 두 쪽 미리보기">
      {pages.slice(spreadIndex, spreadIndex + 2).map((html, index) => <div className="cost-report-preview-page-wrap" key={spreadIndex + index}>
        <div className="cost-report-preview-page"><article className="cost-report-sheet cost-report-page-content" aria-label={`보고서 ${spreadIndex + index + 1}쪽`} dangerouslySetInnerHTML={{ __html: html }} /></div>
        <p className="cost-report-page-number">{spreadIndex + index + 1} / {pages.length}</p>
      </div>)}
    </div>
  </>;
}
