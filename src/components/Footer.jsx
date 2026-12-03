import { priceDataMode } from '../services/priceApi.js';
// # 2026-11-05 | 하단 모델 선택·데이터 안내·사업 소개와 오류 제보 안내
import { useRef, useState } from 'react';
import history from '../services/b300History.json';
import CollectionStatus, { CollectionUpdatedAt } from './CollectionStatus.jsx';
import useAuthSession from '../hooks/useAuthSession.js';
import { authEnabled } from '../services/authSession.js';
import { GPU_MODELS } from '../utils/gpuModels.js';

const notices = {
  source: {
    title: '데이터 출처',
    // # 2026-11-13 | 본문은 실제 API/데모 모드에 맞춰 렌더링
    paragraphs: [],
  },
  pricing: {
    title: '가격·환산 기준',
    paragraphs: ['공개 게시가격 기준이며 실제 계약가격과 다를 수 있습니다.', '기본 비교 단위는 USD / GPU·시간입니다. GPU 1개당 시간 가격은 노드 전체의 시간당 가격을 포함 GPU 수로 나눠 계산합니다.', 'GPU당 단가가 같아도 CPU·RAM·메모리·리전·계약 조건이 동일하다는 의미는 아닙니다. 온디맨드·약정·스팟은 조건을 구분해 비교합니다.', '월·일 단위 가격과 다른 통화의 환산 기준은 실제 데이터 연동 시 확정해 안내합니다. 가격 미공개·견적 문의·누락은 0원으로 표시하지 않습니다.'],
  },
  report: {
    title: '오류 제보',
    paragraphs: ['GPU 모델, 사업자, 리전·계약 조건, 표시된 가격, 확인 시각과 화면 캡처를 함께 보내 주시면 확인에 도움이 됩니다.'],
  },
};

export default function Footer({ models = GPU_MODELS, onAbout, onGpuChange }) {
  const session = useAuthSession();
  const dialogRef = useRef(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const apiMode = priceDataMode === 'api';
  const [notice, setNotice] = useState('source');

  // # 2026-11-05 | 항목 선택 시 안내 창을 열고 닫으면 원래 버튼으로 포커스 복귀
  function openNotice(key) {
    setNotice(key);
    setNoticeOpen(true);
    dialogRef.current.showModal();
  }

  return (
    <footer className="dashboard-footer">
      <div className="dashboard-footer-inner">
        <div className="dashboard-footer-columns">
          {/* # 2026-11-05 | 작은 5PUS 글자 로고를 GPU 모델 메뉴 왼쪽에 배치 */}
          <div className="dashboard-footer-brand">
            <img src="/assets/5PUS-master.svg" width="48" height="20" alt="5PUS" />
          </div>
          <nav aria-label="GPU 모델">
            <h2>GPU 모델</h2>
            {models.map(model => <button key={model} type="button" onClick={() => onGpuChange(model)}>{model}</button>)}
          </nav>
          <nav aria-label="데이터 안내">
            <h2>데이터 안내</h2>
            <button type="button" onClick={() => openNotice('source')}>데이터 출처</button>
            <button type="button" onClick={() => openNotice('pricing')}>가격·환산 기준</button>
          </nav>
          <nav aria-label="5PUS 소개">
            <h2>5PUS</h2>
            <button type="button" onClick={onAbout}>사업 소개</button>
            <button type="button" onClick={() => openNotice('report')}>오류 제보</button>
            {authEnabled && <button type="button" onClick={session.status === 'signed-in' ? session.logout : session.requireLogin}>{session.status === 'signed-in' ? '로그아웃' : '로그인·회원가입'}</button>}
          </nav>
        </div>
        <div className="dashboard-footer-bottom">
          <span>© 2026 5PUS</span>
          <CollectionUpdatedAt />
          {/* # 2026-11-05 | 정책 항목 이름만 표시하며 아직 링크는 연결하지 않음 */}
          <span>개인정보 처리방침 | 이용약관</span>
        </div>
      </div>
      <dialog className="footer-notice" ref={dialogRef} onClose={() => setNoticeOpen(false)} aria-labelledby="footer-notice-title">
        <div className="footer-notice-heading">
          <h2 id="footer-notice-title">{notices[notice].title}</h2>
          <button type="button" aria-label="안내 닫기" onClick={() => dialogRef.current.close()}>×</button>
        </div>
        {/* # 2026-11-13 | 실제 API 연결과 데모 안내를 구분. 기존 안내 창 배치·스타일 유지 */}
        {notice === 'source' ? <>
          <p>{apiMode ? '가격과 상품 정보는 공개된 자료를 바탕으로 제공합니다. 각 사업자의 가격 수집 출처는 가격 비교 목록의 ‘출처’ 링크에서 확인할 수 있습니다.' : '현재 표시된 가격은 시연용 자료입니다. 실제 이용 요금은 각 사업자에서 확인해 주세요.'}</p>
          <p>대시보드 가격은 선택한 통화의 GPU 1장·1시간 단위입니다. 원화는 수집 당시 저장된 값이며, 상품 상세·즐겨찾기·엑셀은 달러 기준입니다. 계약 조건과 갱신 시점에 따라 실제 청구 금액이 달라질 수 있습니다.</p>
          {apiMode && noticeOpen && <CollectionStatus />}
        </> : notice === 'report' ? <><p>오류를 발견하셨다면 <a href="mailto:5PU5@gmail.com">5PU5@gmail.com</a>으로 보내 주세요.</p>{notices.report.paragraphs.map(text => <p key={text}>{text}</p>)}</> : notices[notice].paragraphs.map(text => <p key={text}>{text}</p>)}
        {/* # 2026-11-09 | 그래프 출처·라이선스는 데이터 출처 안내에 모아 표시 */}
        {notice === 'source' && !apiMode && <p>B300·H100·H200 가격 추이: <a href={history.source} target="_blank" rel="noreferrer">GetDeploying, GPU rental price history</a> · <a href={history.license} target="_blank" rel="noreferrer">CC BY 4.0</a> · 기준 {history.snapshotDate}. 원본 주간 이력에서 계약 유형과 기간을 선택해 표시합니다. 회사별 가격은 GetDeploying과 GPU Finder에서 확인한 일부 공개 표본입니다.</p>}
      </dialog>
    </footer>
  );
}
