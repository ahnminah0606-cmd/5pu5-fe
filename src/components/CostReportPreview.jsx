import { useEffect, useRef, useState } from 'react';

// 같은 보고서 내용을 A4 너비에서 측정해 문단·표 단위로 미리보기 쪽을 나눈다.
export default function CostReportPreview({ children }) {
  const source = useRef(null), spread = useRef(null);
  const [pages, setPages] = useState([]);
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
        if (node.classList.contains('cost-report-two-columns') && node.getBoundingClientRect().height > height - used) {
          for (const section of node.children) append(section);
        } else append(node);
      }
      setPages(buckets.map(parts => parts.join('')));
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
    const observer = new ResizeObserver(() => {
      const page = host.querySelector('.cost-report-preview-page');
      if (page) host.style.setProperty('--report-preview-scale', String(page.clientWidth / 794));
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, [pages]);
  return <>
    <div ref={source} className="cost-report-measure" aria-hidden="true" inert>{children}</div>
    <div ref={spread} className="cost-report-spread" aria-label="보고서 두 쪽 미리보기">
      {pages.map((html, index) => <div className="cost-report-preview-page-wrap" key={index}>
        <div className="cost-report-preview-page"><article className="cost-report-sheet cost-report-page-content" aria-label={`보고서 ${index + 1}쪽`} dangerouslySetInnerHTML={{ __html: html }} /></div>
        <p className="cost-report-page-number">{index + 1} / {pages.length}</p>
      </div>)}
    </div>
  </>;
}
