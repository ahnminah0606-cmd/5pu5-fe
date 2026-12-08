import ToolDock, { useToolDock } from './components/ToolDock.jsx';
// # 2026-11-05 | GPU 선택 상태와 양쪽 여백·스크롤 인덱스를 구성하는 메인 화면
import { useEffect, useRef, useState } from 'react';
import { ChartCurrencyProvider, useChartCurrency } from './components/ChartCurrencyToggle.jsx';
import GpuNavigation from './components/GpuNavigation.jsx';
import Landing from './components/Landing.jsx';
import VaultLanding from './components/VaultLanding.jsx';
import Footer from './components/Footer.jsx';
import DataStoryScene from './components/DataStoryScene.jsx';
import MarketSnapshot from './components/MarketSnapshot.jsx';
import HomeUpdates from './components/HomeUpdates.jsx';
import PortalSearch from './components/PortalSearch.jsx';
import NewsWorkspace from './components/NewsWorkspace.jsx';
import { createSectionMagnet } from './utils/sectionMagnet.js';
import PriceSummary from './components/PriceSummary.jsx';
import MarketPriceHistory from './components/MarketPriceHistory.jsx';
import ProviderList from './components/ProviderList.jsx';
import AgentChat from './components/AgentChat.jsx';
import SelectionAgentMenu from './components/SelectionAgentMenu.jsx';
import { agentPanelDefault, clampAgentPanelWidth } from './utils/agentPanelWidth.js';
import FavoriteOfferingsPanel from './components/FavoriteOfferingsPanel.jsx';
import FavoriteComparisonWorkspace from './components/FavoriteComparisonWorkspace.jsx';
import FavoriteProductWorkspace from './components/FavoriteProductWorkspace.jsx';
import { toggleComparison } from './utils/favoriteComparison.js';
import { favoriteOfferingKey } from './utils/favoriteOfferings.js';
import CostCalculatorWorkspace from './components/CostCalculatorWorkspace.jsx';
import { createDefaultFilters } from './utils/filterDefaults.js';
import usePriceData from './hooks/usePriceData.js';
import { visibleGpuModels } from './utils/gpuModels.js';
import { reservedTermOptions } from './utils/contractTerms.js';
import { filtersFromMetadata } from './utils/filterMetadata.js';
import useFavoriteOfferings from './hooks/useFavoriteOfferings.js';
import useFavoriteDetails from './hooks/useFavoriteDetails.js';
import { authEnabled, authSession } from './services/authSession.js';
import useAuthSession from './hooks/useAuthSession.js';
import useRecentOfferings from './hooks/useRecentOfferings.js';

const sections = [
  { id: 'price-history', label: '가격 현황' },
  { id: 'price-comparison', label: '가격 추이' }, // # 2026-11-09 | 두 번째 구역과 인덱스 제목 변경
  { id: 'comparison-guide', label: '가격 비교' }, // # 2026-11-09 | 가격 순위 목록 제목
];

const workspaceRoutes = {
  home: '#dashboard',
  prices: '#price-history',
  news: '#gpu-news',
  picker: '#compare-products',
  comparison: '#favorites-compare',
  cost: '#cost-calculator',
};

function workspaceForHash(hash) {
  if (!hash || hash === '#landing') return 'home';
  if (sections.some(section => hash === `#${section.id}`)) return 'prices';
  return Object.keys(workspaceRoutes).find(key => workspaceRoutes[key] === hash);
}

export default function App() {
  return <ChartCurrencyProvider><DashboardApp /></ChartCurrencyProvider>;
}

function DashboardApp() {
  const [entrance, setEntrance] = useState(() => !window.location.hash || window.location.hash === '#landing');
  const display = useChartCurrency();
  // # 2026-11-16 | 즐겨찾기 상태를 공통으로 보관해 모델·계약 전환 시에도 상품 선택 유지
  const savedOfferings = useFavoriteOfferings();
  const session = useAuthSession();
  const recentScope = session.status === 'signed-in' ? `account:${session.user.user_id}` : session.status === 'checking' || session.status === 'loading' ? null : 'browser';
  const recentOfferings = useRecentOfferings(recentScope);
  const [pendingTool, setPendingTool] = useState(null);
  const canUseTools = !authEnabled || session.status === 'signed-in';
  // # 2026-11-05 | 로그인 없이 랜딩과 메인 화면 사이를 전환
  const [dashboard, setDashboard] = useState(() => new URLSearchParams(window.location.search).get('landing') !== '1');
  const [opening, setOpening] = useState(false);
  // # 2026-11-20 | 채팅 열림을 화면과 공유해 넓은 화면에서만 패널 자리를 확보
  const dock = useToolDock(window.location.hash === '#cost-calculator' ? ['cost'] : []);
  const agentOpen = dock.has('agent');
  const setAgentOpen = value => value ? dock.open('agent') : dock.close('agent');
  const [selectionRequest, setSelectionRequest] = useState(null);
  const costResultsOpen = dock.has('cost');
  const setCostResultsOpen = value => value ? dock.open('cost') : dock.close('cost');
  const [costPanelWidth, setCostPanelWidth] = useState(agentPanelDefault);
  const [agentPanelWidth, setAgentPanelWidth] = useState(360);
  const [agentResizing, setAgentResizing] = useState(false);
  useEffect(() => {
    const fit = () => { setAgentPanelWidth(width => clampAgentPanelWidth(width, window.innerWidth));setCostPanelWidth(width => clampAgentPanelWidth(width, window.innerWidth)); };
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  const favoritesOpen = dock.has('favorites');
  const setFavoritesOpen = value => value ? dock.open('favorites') : dock.close('favorites');
  const [favoriteDetail, setFavoriteDetail] = useState(null);
  const favoriteDetailItem = favoriteDetail?.scope === recentScope ? favoriteDetail.item : null;
  function showFavoriteProduct(item) {
    recentOfferings.remember(item);
    setFavoriteDetail({ scope: recentScope, item });
    setFavoritesOpen(!window.matchMedia('(max-width: 600px)').matches); selectWorkspace('comparison');
    requestAnimationFrame(() => { window.scrollTo({ top: 0, behavior: 'instant' }); document.getElementById('favorite-product-title')?.focus({ preventScroll: true }); });
  }
  function showProductPicker() { setFavoriteDetail(null); setAgentOpen(false); setFavoritesOpen(false); selectWorkspace('picker'); requestAnimationFrame(() => { window.scrollTo({ top: 0, behavior: 'instant' }); document.getElementById('workspace-picker')?.focus({ preventScroll: true }); }); }
  function showFavoriteComparison() { setFavoriteDetail(null); selectWorkspace('comparison'); requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' })); }

  const [comparisonSelection, setComparisonSelection] = useState({ scope: null, items: [], message: '' });
  const comparisonItems = comparisonSelection.scope === recentScope ? comparisonSelection.items : [];
  function toggleComparisonItem(item) {
    setComparisonSelection({ scope: recentScope, ...toggleComparison(comparisonItems, item) });
  }
  // # 2026-11-24 | 가격 화면을 재생성하지 않고 탭만 전환해 회사 선택·목록·입력값을 유지한다.
  const [workspace, setWorkspace] = useState(() => workspaceForHash(window.location.hash) || 'home');
  useEffect(() => {
    function syncWorkspace() {
      const hash = window.location.hash;
      const next = workspaceForHash(hash);
      if (!next) return;
      setDashboard(true);
      setWorkspace(next);
      setEntrance(hash === '#landing' || !hash);
      if (next === 'home') requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      if (hash === workspaceRoutes.prices || hash === workspaceRoutes.news) requestAnimationFrame(() => {
        document.getElementById(`workspace-${next}`)?.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: 'instant' });
      });
    }
    window.addEventListener('hashchange', syncWorkspace);
    return () => window.removeEventListener('hashchange', syncWorkspace);
  }, []);
  const workspaceScroll = useRef({ home: 0, prices: 0, cost: 0, comparison: 0, picker: 0, news: 0 });
  useEffect(() => {
    if (!dashboard || workspace !== 'prices') return;
    return createSectionMagnet(document.getElementById('workspace-prices'));
  }, [dashboard, workspace]);
  function selectWorkspace(next) {
    if (next === workspace) return;
    workspaceScroll.current[workspace] = window.scrollY;
    setWorkspace(next);
    window.history.pushState(null, '', workspaceRoutes[next]);
    requestAnimationFrame(() => window.scrollTo({ top: workspaceScroll.current[next], behavior: 'instant' }));
  }
  // 로그인은 공통 중앙 팝업에서만 한다. 성공하면 처음 요청한 도구로 이어간다.
  function enterTool(tool) {
    setPendingTool(null); if (['agent','favorites','cost'].includes(tool)) dock.open(tool);
    if (tool === 'cost') selectWorkspace('cost');
    if (tool === 'picker') showProductPicker();
    if (tool === 'favorites') {
      // 팀 main과 같이 별 클릭으로 왼쪽 비교 화면과 오른쪽 저장 목록을 함께 연다.
      setFavoriteDetail(null); selectWorkspace('comparison');
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    }
  }
  function requestTool(tool) {
    if (authEnabled && (session.status !== 'signed-in' || !authSession.getAccessToken())) {
      setPendingTool(tool); setAgentOpen(false); setFavoritesOpen(false); if (workspace !== 'home') selectWorkspace('prices'); authSession.requireLogin(); return;
    }
    enterTool(tool);
  }
  useEffect(() => {
    if (!pendingTool) return;
    if (session.status === 'signed-in') enterTool(pendingTool);
    else if (!session.needsLogin && !['checking', 'loading'].includes(session.status)) setPendingTool(null);
  }, [pendingTool, session.status, session.needsLogin]);
  useEffect(() => {
    if (!authEnabled || canUseTools || ['checking', 'loading'].includes(authSession.getSnapshot().status)) return;
    const tool = agentOpen ? 'agent' : workspace === 'picker' ? 'picker' : favoritesOpen || workspace === 'comparison' ? 'favorites' : workspace === 'cost' ? 'cost' : null;
    if (tool) requestTool(tool);
  }, [canUseTools, session.status, workspace, agentOpen, favoritesOpen]);
  // # 2026-11-11 | 공통 모델 목록을 한 번 조회하고 상단·푸터에 공유. 첫 선택은 응답 목록의 첫 모델
  const modelState = usePriceData('models', {});
  const models = visibleGpuModels(modelState.status === 'success' ? modelState.data : null);
  const [selectedModel, setSelectedGpu] = useState(null);
  const selectedGpu = models.includes(selectedModel) ? selectedModel : models[0];
  const detailsState = useFavoriteDetails(savedOfferings.favorites, selectedGpu);
  const favoriteOfferings = { ...savedOfferings, detailsState };
  // # 2026-11-05 | 적용한 조건은 모델별로 부모에서 보관. 실제 가격 조회는 API 연결 후 구현
  const [filtersByModel, setFiltersByModel] = useState({});
  // # 2026-11-13 | 조회 전 005 약정 목록 확인. 메타데이터 오류는 가격 영역에서 재시도
  const filterMetadataState = usePriceData('filters', { gpu_model: selectedGpu });
  const savedFilters = filtersByModel[selectedGpu] || createDefaultFilters();
  const storedFilters = savedFilters.currency === display.currency || (!savedFilters.currency && display.currency === 'USD') ? savedFilters : { ...savedFilters, price:null, ranges:{ ...savedFilters.ranges,price:null } };
  const modelFilters = filterMetadataState.data ? filtersFromMetadata(filterMetadataState.data, storedFilters) : null;
  // # 2026-11-13 | 패널을 열지 않은 첫 조회도 서버 전체 범위를 기본으로 사용
  const currentFilters = { ...storedFilters,currency:display.currency,
    ...(modelFilters ? { gpuCount: modelFilters.gpuCount, price: modelFilters.price, memory: modelFilters.memory, ranges: modelFilters.ranges } : {}),
    contractOptions: reservedTermOptions(filterMetadataState.data) };
  // # 2026-11-20 | 분포 선택은 아래 비교 목록에만 적용해 전체 분포와 요약을 보존
  const [distributionSelection, setDistributionSelection] = useState(null);
  const distributionKey = JSON.stringify([selectedGpu, currentFilters, display.currency]);
  const selectedDistribution = distributionSelection?.key === distributionKey ? distributionSelection : null;
  const comparisonFilters = selectedDistribution ? { ...currentFilters,
    price: selectedDistribution.range, billingType: selectedDistribution.billingType,
    comparisonBillingType: selectedDistribution.billingType,
    contractMonths: selectedDistribution.contractMonths == null ? 'all' : String(selectedDistribution.contractMonths),
    filterRevision: `distribution:${currentFilters.filterRevision || 0}:${selectedDistribution.billingType}:${selectedDistribution.range.join(':')}`,
  } : currentFilters;

  // # 2026-11-13 | 필터 전체는 003에만 전달. 전체를 지원하지 않는 001은 마지막 개별 계약을 유지
  function applyGpuFilters(model, filters) {
    setSelectedGpu(model);
    setFiltersByModel(current => {
      const previous = current[model] || createDefaultFilters();
      const summaryBillingType = previous.billingType === 'all' ? previous.summaryBillingType || 'on_demand' : previous.billingType;
      return { ...current, [model]: { ...previous, ...filters, currency:display.currency, summaryBillingType,
        comparisonBillingType: filters.billingType, filterRevision: (previous.filterRevision || 0) + 1 } };
    });
  }

  function showDashboard() {
    setOpening(false);
    setDashboard(true);
    setWorkspace('prices');
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#price-history`);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function askAboutSelection(text) {
    const page = !dashboard ? '5PUS 서비스 소개' : workspace === 'cost' ? '원가 계산' : workspace === 'picker' || workspace === 'comparison' ? '상품 비교' : 'GPU 시장 가격';
    setSelectionRequest({ id: crypto.randomUUID(), prompt: `선택한 화면을 설명해 주세요.\n\n${page} · ${selectedGpu} · ${display.currency}\n\n${text}` });
    if (!dashboard) showDashboard();
    requestTool('agent');
  }

  function showLanding() {
    setOpening(false);
    setDashboard(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // # 2026-11-25 | 모델·필터 선택은 긴 시작 장면을 다시 거치지 않고 가격 화면으로 이동한다.
  function showPriceData() {
    selectWorkspace('prices');
    requestAnimationFrame(() => document.getElementById('price-history')?.scrollIntoView({ block: 'start', behavior: 'instant' }));
  }
  function showNews() {
    setPendingTool(null); selectWorkspace('news');
    requestAnimationFrame(() => { window.scrollTo({ top: 0, behavior: 'instant' }); document.getElementById('workspace-news')?.focus({ preventScroll: true }); });
  }

  if (!dashboard) {
    return (
      <>
      {/* # 2026-11-05 | 사업 소개와 메인이 같은 GPU 상단바 사용 */}
      <GpuNavigation
        models={models}
        selectedGpu={selectedGpu}
        onGpuChange={(gpu) => {
          setSelectedGpu(gpu);
          showDashboard();
        }}
        onHome={showDashboard}
        filtersByModel={filtersByModel}
        onApplyFilters={(model, filters) => {
          applyGpuFilters(model, filters);
          showDashboard();
        }}
      />
      <div className="landing-view">
        <Landing opening={opening} dashboard={false} setOpening={setOpening}
          showDashboard={showDashboard} />
      </div>
      {/* # 2026-11-05 | 사업 소개에서도 메인과 동일한 공통 푸터 사용 */}
      <Footer models={models} onAbout={showLanding} onGpuChange={(gpu) => {
        setSelectedGpu(gpu);
        showDashboard();
      }} />
      </>
    );
  }

  return (
    <div className={`gpu-preview-shell${canUseTools && dock.state.groups.length > 0 ? ' is-agent-open' : ''}${agentResizing ? ' is-agent-resizing' : ''}`} style={{ '--agent-panel-width': `${agentPanelWidth}px` }}>
      {entrance && <VaultLanding onEnter={() => {
        setEntrance(false);
        requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        window.history.replaceState(null,'',window.location.pathname+window.location.search+'#dashboard');
      }} />}
      <GpuNavigation
        snapshot={<MarketSnapshot active={workspace === 'home' || workspace === 'prices'} model={selectedGpu} filters={currentFilters}
        billingType={filtersByModel[selectedGpu]?.billingType === 'all' ? filtersByModel[selectedGpu]?.summaryBillingType || 'on_demand' : filtersByModel[selectedGpu]?.billingType || 'on_demand'}
        contractMonths={filtersByModel[selectedGpu]?.contractMonths} filterMetadataState={filterMetadataState} />}
        models={models}
        selectedGpu={selectedGpu}
        onGpuChange={gpu => { setSelectedGpu(gpu); if (workspace !== 'picker') showPriceData(); }}
        filtersByModel={filtersByModel}
        onApplyFilters={(model, filters) => { applyGpuFilters(model, filters); if (workspace !== 'picker') showPriceData(); }}
      />
      <div className="gpu-workspace-page">
      <DataStoryScene kind="intro" active={workspace === 'home'} portal={<PortalSearch key={entrance ? 'vault' : 'home'} models={models} onModel={model=>{setSelectedGpu(model);showPriceData();}} onAsk={prompt=>{if(prompt)setSelectionRequest({id:crypto.randomUUID(),prompt});requestTool('agent');}}/>} news={<HomeUpdates active={workspace === 'home'} models={models} onOpenNews={showNews} onCompare={showPriceData} onModelSelect={model => { setSelectedGpu(model); showPriceData(); }} />} />
      <main hidden={workspace === 'home'} id="main-content" className="gpu-preview-content price-dashboard-content" tabIndex={-1}>
        <div className="workspace-panel" role="region" id="workspace-prices" tabIndex={-1} aria-label="가격 비교" hidden={workspace !== 'prices'}>
        <div className="gpu-section-stack">
          {sections.filter(section => section.id !== 'price-comparison').map((section) => (
            <section key={section.id} id={section.id} className="gpu-content-section" aria-labelledby={`${section.id}-title`}>
              {section.id === 'comparison-guide' && <ProviderList model={selectedGpu} filters={comparisonFilters} filterMetadataState={filterMetadataState} favoriteOfferings={favoriteOfferings} onOfferingView={recentOfferings.remember}
                distributionSelection={selectedDistribution} onClearDistribution={() => setDistributionSelection(null)} />}
              {/* # 2026-11-06 | 가격추이 상단에 선택 모델의 가격 요약 표시 */}
              {section.id === 'price-history' && <PriceSummary
                model={selectedGpu}
                filters={currentFilters}
                filterMetadataState={filterMetadataState}
                billingType={filtersByModel[selectedGpu]?.billingType === 'all' ? filtersByModel[selectedGpu]?.summaryBillingType || 'on_demand' : filtersByModel[selectedGpu]?.billingType || 'on_demand'}
                contractMonths={filtersByModel[selectedGpu]?.contractMonths}
                selectedPriceRange={selectedDistribution?.range}
                historyPanel={<MarketPriceHistory compact model={selectedGpu} filters={currentFilters} filterMetadataState={filterMetadataState} favoriteOfferings={favoriteOfferings} />}
                onSelectPriceRange={(range, query) => {
                  setDistributionSelection(current => current?.key === distributionKey && current.billingType === query.billing_type
                    && current.contractMonths === query.contract_months && current.range[0] === range[0] && current.range[1] === range[1]
                    ? null : { key: distributionKey, range, billingType: query.billing_type, contractMonths: query.contract_months });
                  document.getElementById('comparison-guide')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
                }}
                onBillingTypeChange={(billingType, months) => setFiltersByModel(current => ({
                  ...current,
                  [selectedGpu]: {
                    ...(current[selectedGpu] || createDefaultFilters()),
                    billingType,
                    contractMonths: months ? String(months) : 'all',
                  },
                }))}
              />}
            </section>
          ))}
        </div>
        </div>
        <div className="workspace-panel product-picker-workspace" role="region" id="workspace-picker" aria-label="비교 상품 고르기" tabIndex={-1} hidden={workspace !== 'picker' || !canUseTools}>
          {workspace === 'picker' && canUseTools && <ProviderList model={selectedGpu} filters={currentFilters} filterMetadataState={filterMetadataState} favoriteOfferings={favoriteOfferings} comparisonPicker comparisonItems={comparisonItems} onToggleProduct={toggleComparisonItem} onCompareProducts={showFavoriteComparison} onProductOpen={showFavoriteProduct} comparisonNotice={comparisonSelection.scope === recentScope ? comparisonSelection.message : ''} />}
        </div>
        <div className="workspace-panel" role="region" id="workspace-news" aria-label="GPU 뉴스" tabIndex={-1} hidden={workspace !== 'news'}>
          {workspace === 'news' && <NewsWorkspace />}
        </div>
        <div className="workspace-panel" role="region" id="workspace-cost" aria-label="원가계산" hidden={workspace !== 'cost' || !canUseTools}>
          <CostCalculatorWorkspace active={workspace === 'cost' && canUseTools} panelWidth={costPanelWidth} onPanelWidthChange={setCostPanelWidth} onResizeStateChange={setAgentResizing} models={models} defaultModel={selectedGpu} resultsOpen={costResultsOpen} onResultsOpenChange={setCostResultsOpen} />
        </div>
        <div className="workspace-panel" role="region" id="workspace-comparison" aria-label={favoriteDetailItem ? '상품 상세' : '상품 비교'} hidden={workspace !== 'comparison' || !canUseTools}>
          {favoriteDetailItem ? <FavoriteProductWorkspace key={favoriteOfferingKey(favoriteDetailItem)} item={favoriteDetailItem} selected={comparisonItems.some(item => favoriteOfferingKey(item) === favoriteOfferingKey(favoriteDetailItem))} onToggleComparison={toggleComparisonItem} onCompare={showFavoriteComparison} notice={comparisonSelection.scope === recentScope ? comparisonSelection.message : ''} /> : <FavoriteComparisonWorkspace items={comparisonItems} recentItems={recentOfferings.items} onToggleRecent={toggleComparisonItem} onOpenRecent={showFavoriteProduct} recentStorageError={recentOfferings.storageError} notice={comparisonSelection.scope === recentScope ? comparisonSelection.message : ''} onRemove={toggleComparisonItem} onOpenFavorites={showProductPicker} />}
        </div>
      </main>
      <Footer models={models} onAbout={showLanding} onGpuChange={(gpu) => {
        setSelectedGpu(gpu);
        selectWorkspace('prices');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }} />
      </div>
      {(workspace === 'home' || workspace === 'prices') && <SelectionAgentMenu onAsk={askAboutSelection} />}
      <ToolDock dock={dock} width={agentPanelWidth} onWidthChange={setAgentPanelWidth} />
      <AgentChat selectionRequest={selectionRequest} onSelectionConsumed={() => setSelectionRequest(null)} panelWidth={agentPanelWidth} onPanelWidthChange={setAgentPanelWidth} onResizeStateChange={setAgentResizing} open={agentOpen && canUseTools} onOpenChange={value => { if (value || !dock.state.active.includes('agent')) requestTool('agent'); else { setAgentOpen(false); setPendingTool(null); } }} model={selectedGpu} filters={filtersByModel[selectedGpu] || createDefaultFilters()}
        homeSelected={workspace === 'home'} onHomeSelect={() => { setPendingTool(null); setAgentOpen(false); setFavoritesOpen(false); selectWorkspace('home'); requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' })); }}
        costSelected={workspace === 'cost'} onCostSelect={() => requestTool('cost')}
        favoritesOpen={favoritesOpen && canUseTools && dock.state.active.includes('favorites')} favoriteCount={savedOfferings.favorites.length} onFavoritesToggle={() => { if (favoritesOpen && canUseTools && dock.state.active.includes('favorites')) { setFavoritesOpen(false); setFavoriteDetail(null); } else requestTool('favorites'); }} />
      {favoritesOpen && canUseTools && <FavoriteOfferingsPanel favoriteOfferings={favoriteOfferings} onProductOpen={showFavoriteProduct} comparisonItems={comparisonItems} onToggleComparison={toggleComparisonItem} comparisonMessage={comparisonSelection.scope === recentScope ? comparisonSelection.message : ''} onCompare={() => { setFavoritesOpen(false); setFavoriteDetail(null); selectWorkspace('comparison'); requestAnimationFrame(() => { window.scrollTo({ top: 0, behavior: 'instant' }); document.getElementById('favorite-comparison-title')?.focus({ preventScroll: true }); }); }} onClose={() => setFavoritesOpen(false)} />}
    </div>
  );
}
