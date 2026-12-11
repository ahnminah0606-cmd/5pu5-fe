import { selectionQuestion } from './utils/selectionQuestion.js';
import ToolDock, { useToolDock } from './components/ToolDock.jsx';
// # 2026-11-05 | GPU 선택 상태와 양쪽 여백·스크롤 인덱스를 구성하는 메인 화면
import { useEffect, useRef, useState } from 'react';
import { ChartCurrencyProvider, useChartCurrency } from './components/ChartCurrencyToggle.jsx';
import { useModelTabs } from './hooks/useModelTabs.js';
import GpuNavigation from './components/GpuNavigation.jsx';
import Landing from './components/Landing.jsx';
import VaultLanding from './components/VaultLanding.jsx';
import Footer from './components/Footer.jsx';
import DataStoryScene from './components/DataStoryScene.jsx';
import MarketSnapshot from './components/MarketSnapshot.jsx';
import HomeUpdates from './components/HomeUpdates.jsx';
import PortalSearch from './components/PortalSearch.jsx';
import ProductSearchResults from './components/ProductSearchResults.jsx';
import { searchModelInText } from './utils/searchQuery.js';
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
import QuoteWorkspace from './components/QuoteWorkspace.jsx';
import CostReportWorkspace from './components/CostReportWorkspace.jsx';
import ReportMascot from './components/ReportMascot.jsx';
import { createDefaultFilters } from './utils/filterDefaults.js';
import usePriceData from './hooks/usePriceData.js';
import { GPU_MODELS, visibleGpuModels } from './utils/gpuModels.js';
import { reservedTermOptions } from './utils/contractTerms.js';
import { filtersFromMetadata } from './utils/filterMetadata.js';
import useFavoriteOfferings from './hooks/useFavoriteOfferings.js';
import useFavoriteDetails from './hooks/useFavoriteDetails.js';
import { authEnabled, authSession } from './services/authSession.js';
import useAuthSession from './hooks/useAuthSession.js';
import useRecentOfferings from './hooks/useRecentOfferings.js';
import { WorkspaceBridgeProvider, useWorkspaceSource } from './hooks/useWorkspaceBridge.js';
import { createWorkspaceRegistry } from './utils/workspaceRegistry.js';
import { comparisonFromSnapshot, resolveFilterChanges } from './utils/workspaceActions.js';
import { getPriceData } from './services/priceApi.js';
import { fixedUsdGpuHour } from './utils/workspaceContract.js';
import { verifyResolvedOffering } from './services/workspaceOfferings.js';
import { regionLabel } from './utils/regionLabel.js';
import { Globe } from 'lucide-react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from './components/ui/select.jsx';

const sections = [
  { id: 'price-history', label: '가격 현황' },
  { id: 'price-comparison', label: '가격 추이' }, // # 2026-11-09 | 두 번째 구역과 인덱스 제목 변경
  { id: 'comparison-guide', label: '가격 비교' }, // # 2026-11-09 | 가격 순위 목록 제목
];
// FE 탭 ↔ AI 화면 이름(view_context.page). 보고서의 AI 화면 조작은 별도 연결 전까지 알리지 않는다.
const agentPages = { prices: 'prices', picker: 'picker', comparison: 'comparison', cost: 'cost', quotes: 'quote' };
const agentWorkspaces = Object.fromEntries(Object.entries(agentPages).map(([tab, page]) => [page, tab]));
const agentPageList = ['prices', 'favorites', 'picker', 'comparison', 'cost', 'quote'];
// 가격 대시보드의 두 구역. 선택 영역 질문의 sector로 쓴다(data-workspace-sector).
const sectionSectors = { 'price-history': 'market', 'comparison-guide': 'offers' };

const workspaceRoutes = {
  home: '#dashboard',
  search: '#search',
  prices: '#price-history',
  news: '#gpu-news',
  picker: '#compare-products',
  comparison: '#favorites-compare',
  cost: '#cost-calculator',
  quotes: '#quotes',
  report: '#cost-report',
};

function modelFromSearchHash(hash) {
  const model = new URLSearchParams(hash.split('?')[1] || '').get('model');
  return GPU_MODELS.includes(model) ? model : 'B300';
}

function workspaceForHash(hash) {
  hash = hash.split('?')[0];
  if (!hash || hash === '#landing') return 'home';
  if (sections.some(section => hash === `#${section.id}`)) return 'prices';
  return Object.keys(workspaceRoutes).find(key => workspaceRoutes[key] === hash);
}

export default function App() {
  // 채팅이 읽는 화면 구역 등록소. 앱마다 하나.
  const [workspaceRegistry] = useState(() => createWorkspaceRegistry({ verifyOffering: verifyResolvedOffering }));
  return <ChartCurrencyProvider><WorkspaceBridgeProvider registry={workspaceRegistry}><DashboardApp /></WorkspaceBridgeProvider></ChartCurrencyProvider>;
}

function DashboardApp() {
  const [entrance, setEntrance] = useState(() => !window.location.hash || window.location.hash === '#landing');
  const [searchArrival, setSearchArrival] = useState(() => window.location.hash === '#dashboard' ? 'settle' : false);
  const display = useChartCurrency();
  // # 2026-11-16 | 즐겨찾기 상태를 공통으로 보관해 모델·계약 전환 시에도 상품 선택 유지
  const savedOfferings = useFavoriteOfferings();
  const session = useAuthSession();
  const recentScope = session.status === 'signed-in' ? `account:${session.user.user_id}` : session.status === 'checking' || session.status === 'loading' ? null : 'browser';
  const recentOfferings = useRecentOfferings(recentScope);
  const [pendingTool, setPendingTool] = useState(null);
  const [costExampleRequest, setCostExampleRequest] = useState(null);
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
  // 2026-12-08 | AI compare_offerings.billed_hours(상품별 월 과금 시간, 같은 순서). 직접 고치면 toggleComparison이 지운다.
  const comparisonBilledHours = comparisonSelection.scope === recentScope ? comparisonSelection.billedHours || null : null;
  // AI view_context.comparison_history: 이 계정에서 비교한 상품 ID 순서(오래된 순, 최대 5회).
  const [comparisonHistory, setComparisonHistory] = useState({ scope: null, orders: [] });
  const comparisonOrder = comparisonItems.length >= 2 && comparisonItems.length <= 3 ? JSON.stringify(comparisonItems.map(item => item.id)) : null;
  useEffect(() => {
    if (!comparisonOrder) return;
    setComparisonHistory(current => {
      const orders = current.scope === recentScope ? current.orders : [];
      return orders.at(-1) === comparisonOrder ? current : { scope: recentScope, orders: [...orders, comparisonOrder].slice(-5) };
    });
  }, [comparisonOrder, recentScope]);
  function toggleComparisonItem(item) {
    setComparisonSelection({ scope: recentScope, ...toggleComparison(comparisonItems, item) });
  }
  // # 2026-11-24 | 가격 화면을 재생성하지 않고 탭만 전환해 회사 선택·목록·입력값을 유지한다.
  const [workspace, setWorkspace] = useState(() => workspaceForHash(window.location.hash) || 'home');
  useEffect(() => {
    if (workspace === 'prices') { if (!agentOpen) dock.open('sellers'); }
  }, [workspace]);

  const [searchModel, setSearchModel] = useState(() => modelFromSearchHash(window.location.hash));
  const [searchQuestion,setSearchQuestion] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] || '').get('q') || '');
  const [newsModel, setNewsModel] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] || '').get('model') || 'all');
  const [reportRecordId, setReportRecordId] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] || '').get('record'));
  useEffect(() => {
    function syncWorkspace() {
      const hash = window.location.hash;
      const next = workspaceForHash(hash);
      if (!next) return;
      setDashboard(true);
      setWorkspace(next);
      if (next === 'search') { setSearchModel(modelFromSearchHash(hash));setSearchQuestion(new URLSearchParams(hash.split('?')[1] || '').get('q') || ''); }
      if (next === 'news') setNewsModel(new URLSearchParams(hash.split('?')[1] || '').get('model') || 'all');
      if (next === 'report') setReportRecordId(new URLSearchParams(hash.split('?')[1] || '').get('record'));
      setEntrance(hash === '#landing' || !hash);
      if (next === 'home') requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      if (['prices', 'news', 'search', 'report'].includes(next)) requestAnimationFrame(() => {
        document.getElementById(`workspace-${next}`)?.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: 'instant' });
      });
    }
    window.addEventListener('hashchange', syncWorkspace);
    return () => window.removeEventListener('hashchange', syncWorkspace);
  }, []);
  const workspaceScroll = useRef({ home: 0, prices: 0, cost: 0, comparison: 0, picker: 0, news: 0, quotes: 0, search: 0, report: 0 });
  const [quoteRequest, setQuoteRequest] = useState(null);
  useEffect(() => { setQuoteRequest(null); }, [session.revision]);
  useEffect(() => {
    if (!dashboard || workspace !== 'prices') return;
    return createSectionMagnet(document.getElementById('workspace-prices'));
  }, [dashboard, workspace]);
  function selectWorkspace(next, route = workspaceRoutes[next], historyState = null) {
    if (next === workspace && route === window.location.hash) return;
    workspaceScroll.current[workspace] = window.scrollY;
    setWorkspace(next);
    window.history.pushState(historyState, '', route);
    requestAnimationFrame(() => window.scrollTo({ top: workspaceScroll.current[next], behavior: 'instant' }));
  }
  function openCostReport() {
    setReportRecordId(null); setCostResultsOpen(false); selectWorkspace('report');
    requestAnimationFrame(() => { document.getElementById('workspace-report')?.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: 'instant' }); });
  }
  // 로그인은 공통 중앙 팝업에서만 한다. 성공하면 처음 요청한 도구로 이어간다.
  function enterTool(requestedTool) {
    const selectionOnly = requestedTool === 'agent-selection';
    const tool = selectionOnly ? 'agent' : requestedTool;
    setPendingTool(null); if (['agent','favorites','cost'].includes(tool)) dock.open(tool);
    if (tool === 'agent' && !agentPages[workspace] && !['home', 'news'].includes(workspace) && !selectionOnly) selectWorkspace('prices');
    if (tool === 'cost') selectWorkspace('cost');
    if (tool === 'quotes') selectWorkspace('quotes');
    if (tool === 'picker') showProductPicker();
    if (tool === 'favorites') {
      // 팀 main과 같이 별 클릭으로 왼쪽 비교 화면과 오른쪽 저장 목록을 함께 연다.
      setFavoriteDetail(null); selectWorkspace('comparison');
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    }
  }
  function requestTool(tool) {
    if (authEnabled && (session.status !== 'signed-in' || !authSession.getAccessToken())) {
      setPendingTool(tool); setAgentOpen(false); setFavoritesOpen(false); if (workspace !== 'home' && workspace !== 'news') selectWorkspace('prices'); authSession.requireLogin(); return;
    }
    enterTool(tool);
  }
  useEffect(() => {
    if (!pendingTool) return;
    if (session.status === 'signed-in') enterTool(pendingTool);
    else if (!session.needsLogin && !['checking', 'loading'].includes(session.status)) { setPendingTool(null); setSelectionRequest(null); }
  }, [pendingTool, session.status, session.needsLogin]);
  useEffect(() => {
    if (!authEnabled || canUseTools || ['checking', 'loading'].includes(authSession.getSnapshot().status)) return;
    const tool = agentOpen ? 'agent' : workspace === 'picker' ? 'picker' : favoritesOpen || workspace === 'comparison' ? 'favorites' : workspace === 'cost' ? 'cost' : workspace === 'quotes' ? 'quotes' : null;
    if (tool) requestTool(tool);
  }, [canUseTools, session.status, workspace, agentOpen, favoritesOpen]);
  // # 2026-11-11 | 공통 모델 목록을 한 번 조회하고 상단·푸터에 공유. 첫 선택은 응답 목록의 첫 모델
  const modelState = usePriceData('models', {});
  const models = visibleGpuModels(modelState.status === 'success' ? modelState.data : null);
  const tabPreferences = useModelTabs(session);
  const [selectedModel, selectModel] = useState(null);
  const visibleTabs = tabPreferences.tabs.filter(model => models.includes(model));
  const selectedGpu = visibleTabs.includes(selectedModel) ? selectedModel : visibleTabs[0] ?? models[0];
  function setSelectedGpu(model) {
    if (!tabPreferences.tabs.includes(model)) tabPreferences.change([...tabPreferences.tabs, model]);
    selectModel(model);
  }
  useEffect(() => {
    if (workspace === 'search' && selectedGpu !== searchModel && models.includes(searchModel)) setSelectedGpu(searchModel);
  }, [workspace, searchModel, selectedGpu, models.join('|')]);
  const detailsState = useFavoriteDetails(savedOfferings.favorites, null);
  function openQuotes(kind, calculation) { setQuoteRequest({ id: crypto.randomUUID(), kind, calculation }); requestTool('quotes'); }
  const favoriteOfferings = { ...savedOfferings, detailsState };
  // # 2026-11-05 | 적용한 조건은 모델별로 부모에서 보관. 실제 가격 조회는 API 연결 후 구현
  const [filtersByModel, setFiltersByModel] = useState({});
  const [selectedRegion, setSelectedRegion] = useState('all');
  // # 2026-11-13 | 조회 전 005 약정 목록 확인. 메타데이터 오류는 가격 영역에서 재시도
  const filterMetadataState = usePriceData('filters', { gpu_model: selectedGpu });
  const savedFilters = { ...(filtersByModel[selectedGpu] || createDefaultFilters()), region: selectedRegion };
  const storedFilters = savedFilters.currency === display.currency || (!savedFilters.currency && display.currency === 'USD') ? savedFilters : { ...savedFilters, price:null, ranges:{ ...savedFilters.ranges,price:null } };
  const modelFilters = filterMetadataState.data ? filtersFromMetadata(filterMetadataState.data, storedFilters) : null;
  // # 2026-11-13 | 패널을 열지 않은 첫 조회도 서버 전체 범위를 기본으로 사용
  const currentFilters = { ...storedFilters,currency:display.currency,
    ...(modelFilters ? { gpuCount: modelFilters.gpuCount, price: modelFilters.price, memory: modelFilters.memory, ranges: modelFilters.ranges } : {}),
    contractOptions: reservedTermOptions(filterMetadataState.data) };
  // # 2026-11-20 | 분포 선택은 아래 비교 목록에만 적용해 전체 분포와 요약을 보존
  const [distributionSelection, setDistributionSelection] = useState(null);
  const distributionKey = JSON.stringify([selectedGpu,
    { ...currentFilters, comparisonBillingType: undefined, billingSelectionRevision: undefined }, display.currency]);
  const selectedDistribution = distributionSelection?.key === distributionKey ? distributionSelection : null;
  const comparisonFilters = selectedDistribution ? { ...currentFilters,
    price: selectedDistribution.range, billingType: selectedDistribution.billingType,
    comparisonBillingType: selectedDistribution.billingType,
    contractMonths: selectedDistribution.contractMonths == null ? 'all' : String(selectedDistribution.contractMonths),
    filterRevision: `distribution:${currentFilters.filterRevision || 0}:${selectedDistribution.billingType}:${selectedDistribution.range.join(':')}`,
  } : currentFilters;

  function synchronizeListContract(billingType) {
    setFiltersByModel(current => {
      const previous = current[selectedGpu] || createDefaultFilters();
      return { ...current, [selectedGpu]: { ...previous, comparisonBillingType: billingType,
        billingSelectionRevision: (previous.billingSelectionRevision || 0) + 1 } };
    });
  }

  // # 2026-11-13 | 필터 전체는 003에만 전달. 전체를 지원하지 않는 001은 마지막 개별 계약을 유지
  // # 2026-12-08 | AI가 계약 방식·약정 기간을 지정하면(contractChosen) 값이 같아도 목록 탭을 맞춘다(AI dfbc877: 다른 필터만 바꿀 때는 이 값을 보내지 않음).
  function applyGpuFilters(model, filters, { contractChosen = false } = {}) {
    setSelectedGpu(model);
    setSelectedRegion(filters.region || 'all');
    setFiltersByModel(current => {
      const previous = current[model] || createDefaultFilters();
      const contractChanged = contractChosen || filters.billingType !== previous.billingType
        || filters.contractMonths !== previous.contractMonths;
      const summaryBillingType = previous.billingType === 'all' ? previous.summaryBillingType || 'on_demand' : previous.billingType;
      return { ...current, [model]: { ...previous, ...filters, currency:display.currency, summaryBillingType,
        comparisonBillingType: contractChanged ? filters.billingType : previous.comparisonBillingType,
        billingSelectionRevision: (previous.billingSelectionRevision || 0) + Number(contractChanged),
        filterRevision: (previous.filterRevision || 0) + 1 } };
    });
  }

  function showDashboard() {
    setOpening(false);
    setDashboard(true);
    setWorkspace('prices');
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#price-history`);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // 2026-12-08 | 선택 영역 질문(AI V3 selection). sector는 가장 많이 겹친 화면 구역(market·trend·offers),
  // offeringKeys는 영역에 걸린 가격표 상품([model, id]). 채팅이 다음 질문의 view_context에 담고, 메뉴를 옮기면 버린다.
  function askAboutSelection(text, { sector = null, offeringKeys = [], models: selectedModels = [], currency = display.currency } = {}) {
    const page = !dashboard ? '5PUS 서비스 소개' : workspace === 'news' ? 'GPU 뉴스' : workspace === 'cost' ? '원가 계산' : workspace === 'quotes' ? '견적' : workspace === 'picker' || workspace === 'comparison' ? '상품 비교' : 'GPU 시장 가격';
    const quoteModels = selectedModels.filter(model => models.includes(model));
    setSelectionRequest({ id: crypto.randomUUID(), sector, excerpt: text, offeringKeys, page: agentPage || null,
      prompt: selectionQuestion({ text, page, model: quoteModels.length ? quoteModels.join(', ') : selectedGpu, currency, sector }) });
    if (!dashboard) showDashboard();
    requestTool(workspace === 'home' ? 'agent-selection' : 'agent');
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
  function showNews(model = 'all') {
    const targetModel = typeof model === 'string' ? model : 'all';
    setNewsModel(targetModel);
    setPendingTool(null); selectWorkspace('news', targetModel === 'all' ? workspaceRoutes.news : `#gpu-news?model=${encodeURIComponent(targetModel)}`);
    requestAnimationFrame(() => { window.scrollTo({ top: 0, behavior: 'instant' }); document.getElementById('workspace-news')?.focus({ preventScroll: true }); });
  }

  function askFromSearch(question) {
    const prompt = question.trim();
    if (!prompt) return;
    const related = searchModelInText(prompt, models);
    if (related) setSelectedGpu(related);
    setSelectionRequest({ id: crypto.randomUUID(), prompt, autoSend: true });
    requestTool('agent-selection');
  }

  function showSearchResults(model, question = '') {
    setAgentOpen(false);setPendingTool(null);setSelectionRequest(null);
    const related = model || searchModelInText(question,models);
    if (related) { setSelectedGpu(related);setSearchModel(related); }
    setSearchQuestion(question);
    selectWorkspace('search', `#search?${new URLSearchParams({...(related ? {model:related} : {}),...(question ? {q:question} : {})})}`, { searchFromHome: workspace === 'home' });
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.getElementById('workspace-search')?.focus({ preventScroll: true });
    });
  }
  function openSearchPrices({ provider = 'all', comparison = false } = {}) {
    setSelectedGpu(searchModel);
    setDistributionSelection(null);
    setFiltersByModel(previous => ({ ...previous, [searchModel]: {
      ...createDefaultFilters(), provider, billingType: comparison ? 'all' : 'on_demand', currency: display.currency, summaryBillingType: 'on_demand',
      comparisonBillingType: comparison ? 'all' : 'on_demand', filterRevision: (previous[searchModel]?.filterRevision || 0) + 1,
      billingSelectionRevision: (previous[searchModel]?.billingSelectionRevision || 0) + 1,
    } }));
    selectWorkspace('prices');
    requestAnimationFrame(() => document.getElementById(comparison ? 'comparison-guide' : 'price-history')?.scrollIntoView({ block: 'start', behavior: 'instant' }));
  }

  // 2026-12-08 | AI 화면 동작(feat/85) 기준 구역. 질문 때 보낼 공통 화면 상태(read)와,
  // 응답 동작을 기존 화면 함수로 실행하는 처리기(handlers)를 등록한다. 계약: docs/agent-workspace.md
  // 채팅 패널은 그대로 두고 화면만 바꾼다(즐겨찾기는 기존처럼 같은 자리의 패널이라 채팅을 닫는다).
  const agentPage = workspace === 'comparison' && favoritesOpen ? 'favorites' : agentPages[workspace];
  const favoriteEntry = (item, selected) => {
    const result = detailsState.results.find(row => row.model === item.model && row.offeringId === item.id);
    return { item, selected, favorite: savedOfferings.isFavorite(item), fixedUsdGpuHour: result?.status === 'success' ? fixedUsdGpuHour(result.data) : null };
  };

  function readAppWorkspace() {
    if (!dashboard || !canUseTools || !agentPage) return null;
    return {
      page: agentPage,
      pages: agentPageList,
      currency: ['favorites', 'comparison'].includes(agentPage) ? 'USD' : display.currency,
      filters: ['favorites', 'comparison'].includes(agentPage) ? { model: selectedGpu, billingType: 'all' } : { model: selectedGpu, ...currentFilters },
      account: session.status === 'signed-in' ? session.user?.user_id ?? null : null,
      comparisonHistory: comparisonHistory.scope === recentScope ? comparisonHistory.orders.map(order => JSON.parse(order)) : [],
      // 비교에 담은 상품이 먼저, 상품 상세를 보고 있으면 그 상품. 가격표 행은 offers 구역(ProviderList)이 더한다.
      offerings: [
        ...comparisonItems.map(item => favoriteEntry(item, true)),
        ...(workspace === 'comparison' && favoritesOpen ? savedOfferings.favorites.map(item => favoriteEntry(item, false)) : []),
        ...(workspace === 'comparison' && favoriteDetailItem ? [favoriteEntry(favoriteDetailItem, false)] : []),
      ],
      busy: filterMetadataState.status === 'loading' || savedOfferings.blocked,
    };
  }

  const appWorkspaceHandlers = {
    async navigate({ page }) {
      if (page === 'favorites') { enterTool('favorites'); return; }
      const next = agentWorkspaces[page];
      if (!next) throw new Error('이 화면은 아직 열 수 없어요.');
      if (['prices', 'picker', 'comparison'].includes(next)) setFavoriteDetail(null);
      setFavoritesOpen(false);
      selectWorkspace(next);
    },
    // 대상 GPU의 필터 선택지(PRICE-005)로 요청 범위를 맞춘 뒤 기존 필터 적용 함수를 부른다.
    async apply_filters(action, { signal }) {
      const target = action.changes.model ?? selectedGpu;
      const metadata = target === selectedGpu && filterMetadataState.status === 'success'
        ? filterMetadataState.data
        : await getPriceData('filters', { gpu_model: target, currency: display.currency }, { signal });
      const previous = target === selectedGpu ? currentFilters : { ...(filtersByModel[target] || createDefaultFilters()), region: selectedRegion };
      const { model, filters } = resolveFilterChanges({ action, model: selectedGpu, models, currentFilters: previous, metadata,
        currency: display.currency });
      setDistributionSelection(null);
      // AI가 계약 방식·약정 기간을 지정했으면 지금과 같은 값이어도 목록 탭을 맞춘다("전체 계약 보여 줘" → All 탭).
      applyGpuFilters(model, filters, {
        contractChosen: action.changes.billingType !== undefined || action.changes.contractMonths !== undefined });
    },
    // 요청 당시 목록의 상품으로 비교 선택을 정확히 교체한다(2~3개). billed_hours는 같은 순서로 보관한다.
    async compare_offerings(action, { refs }) {
      if (!recentScope) throw new Error('로그인 상태를 확인하는 중이에요.');
      const items = comparisonFromSnapshot(refs, action.indices);
      setFavoriteDetail(null);
      setComparisonSelection({ scope: recentScope, items, message: '', ...(action.billedHours ? { billedHours: action.billedHours } : {}) });
    },
    // 이미 원하는 상태면 건너뛰고, 기존 저장 경로(브라우저·계정)로 하나씩 반영한다.
    async set_favorites(action, { refs }) {
      for (const index of action.indices) {
        const item = refs[index];
        if (!item) throw new Error('즐겨찾기할 상품을 요청 당시 목록에서 찾지 못했어요.');
        await savedOfferings.setFavorite(item, action.favorite);
      }
    },
  };
  useWorkspaceSource('app', { base: true, order: 0, read: readAppWorkspace, handlers: appWorkspaceHandlers });

  if (!dashboard) {
    return (
      <>
      {/* # 2026-11-05 | 사업 소개와 메인이 같은 GPU 상단바 사용 */}
      <GpuNavigation preferences={tabPreferences}
        models={models}
        selectedGpu={selectedGpu}
        onGpuChange={(gpu) => {
          setSelectedGpu(gpu);
          showDashboard();
        }}
        onHome={showDashboard}
        filtersByModel={Object.fromEntries(models.map(model => [model, { ...(filtersByModel[model] || createDefaultFilters()), region: selectedRegion }]))}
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
    <div className={`gpu-preview-shell${(canUseTools || dock.has('sellers')) && dock.state.groups.length > 0 ? ' is-agent-open' : ''}${agentResizing ? ' is-agent-resizing' : ''}`} style={{ '--agent-panel-width': `${agentPanelWidth}px` }}>
      {entrance && <VaultLanding onEnter={() => {
        setSearchArrival('flight');
        setEntrance(false);
        requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        window.history.replaceState(null,'',window.location.pathname+window.location.search+'#dashboard');
      }} />}
      <GpuNavigation preferences={tabPreferences}
        snapshot={<MarketSnapshot mode="single" active={dashboard} model={workspace === 'search' ? searchModel : selectedGpu} models={models} />}
        models={models}
        selectedGpu={selectedGpu}
        onGpuChange={gpu => { setSelectedGpu(gpu); if (workspace !== 'picker') showPriceData(); }}
        filtersByModel={Object.fromEntries(models.map(model => [model, { ...(filtersByModel[model] || createDefaultFilters()), region: selectedRegion }]))}
        onApplyFilters={(model, filters) => { applyGpuFilters(model, filters); if (workspace !== 'picker') showPriceData(); }}
      />
      <div className="gpu-workspace-page">
      <DataStoryScene kind="intro" active={workspace === 'home'} portal={<PortalSearch key={entrance ? 'vault' : 'home'} arrival={!entrance && searchArrival} onArrivalDone={() => setSearchArrival(false)} models={models} onModel={showSearchResults} onCost={() => requestTool('cost')} onReport={openCostReport} onAsk={(prompt)=>{if(prompt?.trim())askFromSearch(prompt);else requestTool('agent-selection');}}/>} news={<HomeUpdates active={workspace === 'home'} models={models} region={selectedRegion} onOpenNews={showNews} onCompare={showPriceData} onModelSelect={model => { setSelectedGpu(model); showPriceData(); }} />} />
      {!entrance && <div className="home-region-picker"><Select value={selectedRegion} onValueChange={value => { if (value) setSelectedRegion(value); }}>
        <SelectTrigger className="home-region-trigger" aria-label="사업자 국가 선택" title="사업자 국가 선택"><Globe size={19} aria-hidden="true"/></SelectTrigger>
        <SelectContent className="home-region-popup" side="top" align="end" alignOffset={-48} sideOffset={10} alignItemWithTrigger={false}><SelectGroup>
          <SelectItem value="all">전체 국가</SelectItem><SelectItem value="KR">국내 (한국)</SelectItem><SelectItem value="overseas">국외 (한국 제외)</SelectItem>
          {(filterMetadataState.data?.regions || []).filter(item => item.code !== 'KR').map(item => <SelectItem key={item.code} value={item.code}>{regionLabel(item.code, item.label)}</SelectItem>)}
          {!['all', 'KR', 'overseas'].includes(selectedRegion) && !filterMetadataState.data?.regions?.some(item => item.code === selectedRegion) && <SelectItem value={selectedRegion}>{regionLabel(selectedRegion)}</SelectItem>}
        </SelectGroup></SelectContent>
      </Select></div>}
      <main hidden={workspace === 'home'} id="main-content" className="gpu-preview-content price-dashboard-content" tabIndex={-1}>
        <div className="workspace-panel" role="region" id="workspace-prices" tabIndex={-1} aria-label="가격 비교" hidden={workspace !== 'prices'}>
        <div className="gpu-section-stack">
          {sections.filter(section => section.id !== 'price-comparison').map((section) => (
            <section key={section.id} id={section.id} className="gpu-content-section" aria-labelledby={`${section.id}-title`} data-workspace-sector={sectionSectors[section.id]}>
              {section.id === 'comparison-guide' && <ProviderList sellerDock={dock} model={selectedGpu} filters={comparisonFilters} filterMetadataState={filterMetadataState} favoriteOfferings={favoriteOfferings} onOfferingView={recentOfferings.remember}
                distributionSelection={selectedDistribution} onClearDistribution={() => {
                  setDistributionSelection(null);
                  synchronizeListContract(currentFilters.billingType);
                }} />}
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
                  const clear = selectedDistribution?.billingType === query.billing_type
                    && selectedDistribution.contractMonths === query.contract_months
                    && selectedDistribution.range[0] === range[0] && selectedDistribution.range[1] === range[1];
                  setDistributionSelection(clear ? null : {
                    key: distributionKey, range, billingType: query.billing_type, contractMonths: query.contract_months,
                  });
                  synchronizeListContract(clear ? currentFilters.billingType : query.billing_type);
                  document.getElementById('comparison-guide')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
                }}
                onBillingTypeChange={(billingType, months) => applyGpuFilters(selectedGpu, {
                  ...currentFilters,
                  billingType,
                  contractMonths: months ? String(months) : 'all',
                })}
              />}
            </section>
          ))}
        </div>
        </div>
        <div className="workspace-panel" role="region" id="workspace-search" aria-label="제품 검색 결과" tabIndex={-1} hidden={workspace !== 'search'}>
          {workspace === 'search' && <ProductSearchResults key={`${searchModel}:${searchQuestion}`} model={searchQuestion ? searchModelInText(searchQuestion,models) : searchModel} query={searchQuestion} models={models} favorites={savedOfferings.favorites} region={selectedRegion}
            onSearch={showSearchResults} onAsk={askFromSearch} onBack={() => { if (window.history.state?.searchFromHome) window.history.back(); else selectWorkspace('home'); }}
            onDashboard={() => openSearchPrices()} onProviders={() => openSearchPrices({ comparison: true })}
            onProvider={provider => openSearchPrices({ provider, comparison: true })} onNews={() => showNews(searchQuestion && !searchModelInText(searchQuestion,models) ? 'all' : searchModel)}
            onCost={() => { setSelectedGpu(searchModel); requestTool('cost'); }} onProduct={showFavoriteProduct} />}
        </div>
        <div className="workspace-panel product-picker-workspace" role="region" id="workspace-picker" aria-label="비교 상품 고르기" tabIndex={-1} hidden={workspace !== 'picker' || !canUseTools}>
          {workspace === 'picker' && canUseTools && <ProviderList model={selectedGpu} filters={currentFilters} filterMetadataState={filterMetadataState} favoriteOfferings={favoriteOfferings} comparisonPicker comparisonItems={comparisonItems} onToggleProduct={toggleComparisonItem} onCompareProducts={showFavoriteComparison} onProductOpen={showFavoriteProduct} comparisonNotice={comparisonSelection.scope === recentScope ? comparisonSelection.message : ''} />}
        </div>
        <div className="workspace-panel" role="region" id="workspace-news" aria-label="GPU 뉴스" tabIndex={-1} hidden={workspace !== 'news'}>
          {workspace === 'news' && <NewsWorkspace key={newsModel} initialModel={newsModel} />}
        </div>
        <div className="workspace-panel" role="region" id="workspace-cost" aria-label="원가계산" hidden={workspace !== 'cost' || !canUseTools}>
          <CostCalculatorWorkspace exampleRequest={costExampleRequest} active={workspace === 'cost' && canUseTools} panelWidth={costPanelWidth} onPanelWidthChange={setCostPanelWidth} onResizeStateChange={setAgentResizing} models={models} defaultModel={selectedGpu} resultsOpen={costResultsOpen} onResultsOpenChange={setCostResultsOpen}
            onPreviewQuote={draft => { setQuoteRequest({ id: crypto.randomUUID(), kind: 'preview', draft }); requestTool('quotes'); }} onCreateQuote={record => openQuotes('create', record)} onShowQuotes={() => requestTool('quotes')} />
        </div>
        <div className="workspace-panel" role="region" id="workspace-quotes" aria-label="견적" hidden={workspace !== 'quotes' || !canUseTools}>
          <QuoteWorkspace active={workspace === 'quotes' && canUseTools} request={quoteRequest} onRequestHandled={() => setQuoteRequest(null)} onOpenCost={() => requestTool('cost')} />
        </div>
        <div className="workspace-panel" role="region" id="workspace-report" aria-label="원가 분석 보고서" tabIndex={-1} hidden={workspace !== 'report'}>
          {workspace === 'report' && <><CostReportWorkspace recordId={reportRecordId} onBack={() => requestTool('cost')} /><ReportMascot /></>}
        </div>
        <div className="workspace-panel" role="region" id="workspace-comparison" aria-label={favoriteDetailItem ? '상품 상세' : '상품 비교'} hidden={workspace !== 'comparison' || !canUseTools}>
          {favoriteDetailItem ? <FavoriteProductWorkspace key={favoriteOfferingKey(favoriteDetailItem)} item={favoriteDetailItem} selected={comparisonItems.some(item => favoriteOfferingKey(item) === favoriteOfferingKey(favoriteDetailItem))} onToggleComparison={toggleComparisonItem} onCompare={showFavoriteComparison} notice={comparisonSelection.scope === recentScope ? comparisonSelection.message : ''} /> : <FavoriteComparisonWorkspace items={comparisonItems} billedHours={comparisonBilledHours} recentItems={recentOfferings.items} onToggleRecent={toggleComparisonItem} onOpenRecent={showFavoriteProduct} recentStorageError={recentOfferings.storageError} notice={comparisonSelection.scope === recentScope ? comparisonSelection.message : ''} onRemove={toggleComparisonItem} onOpenFavorites={showProductPicker} />}
        </div>
      </main>
      <Footer models={models} onAbout={showLanding} onGpuChange={(gpu) => {
        setSelectedGpu(gpu);
        selectWorkspace('prices');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }} />
      </div>
      {['home', 'prices', 'news', 'comparison', 'picker'].includes(workspace) && <SelectionAgentMenu rootId={favoritesOpen && dock.state.active.includes('favorites') ? 'workspace-favorites' : workspace === 'news' ? 'workspace-news' : workspace === 'home' ? 'workspace-home' : workspace === 'comparison' ? 'workspace-comparison' : workspace === 'picker' ? 'workspace-picker' : 'workspace-prices'} onAsk={askAboutSelection} />}
      <ToolDock dock={dock} width={agentPanelWidth} onWidthChange={setAgentPanelWidth} />
      <AgentChat onFillCostExamples={() => setCostExampleRequest({ id: crypto.randomUUID(), sessionRevision: session.revision })} onSellersToggle={() => {
        if (dock.has('sellers') && dock.state.active.includes('sellers')) dock.close('sellers');
        else dock.open('sellers');
      }} sellersOpen={dock.state.active.includes('sellers')} workspacePage={agentPage} selectionRequest={selectionRequest} onSelectionConsumed={() => setSelectionRequest(null)} panelWidth={agentPanelWidth} onPanelWidthChange={setAgentPanelWidth} onResizeStateChange={setAgentResizing} open={agentOpen && canUseTools} onOpenChange={value => { if (value || !dock.state.active.includes('agent')) requestTool('agent'); else { setAgentOpen(false); setPendingTool(null); } }} model={selectedGpu} filters={currentFilters}
        homeSelected={workspace === 'home'} onHomeSelect={() => { setPendingTool(null); setAgentOpen(false); setFavoritesOpen(false); selectWorkspace('home'); requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' })); }}
        costSelected={workspace === 'cost'} onCostSelect={() => requestTool('cost')}
        reportSelected={workspace === 'report'} onReportSelect={openCostReport}
        favoritesOpen={favoritesOpen && canUseTools && dock.state.active.includes('favorites')} favoriteCount={savedOfferings.favorites.length} onFavoritesToggle={() => { if (favoritesOpen && canUseTools && dock.state.active.includes('favorites')) { setFavoritesOpen(false); setFavoriteDetail(null); } else requestTool('favorites'); }} />
      {favoritesOpen && canUseTools && <FavoriteOfferingsPanel favoriteOfferings={favoriteOfferings} onProductOpen={showFavoriteProduct} comparisonItems={comparisonItems} onToggleComparison={toggleComparisonItem} comparisonMessage={comparisonSelection.scope === recentScope ? comparisonSelection.message : ''} onCompare={() => { setFavoritesOpen(false); setFavoriteDetail(null); selectWorkspace('comparison'); requestAnimationFrame(() => { window.scrollTo({ top: 0, behavior: 'instant' }); document.getElementById('favorite-comparison-title')?.focus({ preventScroll: true }); }); }} onClose={() => setFavoritesOpen(false)} />}
    </div>
  );
}
