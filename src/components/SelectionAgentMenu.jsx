import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './selection-agent-menu.css';
import { chartCaptureText } from '../utils/chartCapture.js';
import { newsSelectionText } from '../utils/newsSelection.js';

const bounds = (a,b) => ({ left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y) });
const intersects = (a,b) => a.width>0 && a.height>0 && a.left<b.left+b.width && a.right>b.left && a.top<b.top+b.height && a.bottom>b.top;
// A scrollable provider list may contain rows laid out below its visible edge.
function visibleIntersection(area) {
  const clips = new Map();
  const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  function clipFor(element) {
    if (!element) return viewport;
    if (clips.has(element)) return clips.get(element);
    const parent = clipFor(element.parentElement);
    const style = getComputedStyle(element);
    const bounds = element.getBoundingClientRect();
    const clipsX = style.overflowX !== 'visible', clipsY = style.overflowY !== 'visible';
    const clip = {
      left: clipsX ? Math.max(parent.left, bounds.left + element.clientLeft) : parent.left,
      right: clipsX ? Math.min(parent.right, bounds.left + element.clientLeft + element.clientWidth) : parent.right,
      top: clipsY ? Math.max(parent.top, bounds.top + element.clientTop) : parent.top,
      bottom: clipsY ? Math.min(parent.bottom, bounds.top + element.clientTop + element.clientHeight) : parent.bottom,
    };
    clips.set(element, clip);
    return clip;
  }
  return (box, parent) => {
    if (!intersects(box, area)) return false;
    const clip = clipFor(parent);
    return Math.max(box.left, clip.left, area.left) < Math.min(box.right, clip.right, area.left + area.width)
      && Math.max(box.top, clip.top, area.top) < Math.min(box.bottom, clip.bottom, area.top + area.height);
  };
}
function regionText(root, area, visible) {
  if(!root)return '';
  if (root.id === 'workspace-news') {
    const articles = [...root.querySelectorAll('[data-agent-news]')].filter(element =>
      !element.closest('[hidden],[inert]') && visible(element.getBoundingClientRect(), element.parentElement))
      .flatMap(element => { try { return [JSON.parse(element.dataset.agentNews)]; } catch { return []; } });
    return newsSelectionText(articles);
  }
  const chartLines=[];
  root.querySelectorAll('[data-agent-chart]').forEach(chart=>{
    const box=chart.getBoundingClientRect();
    if(!visible(box,chart.parentElement)||chart.closest('[hidden],[inert]'))return;
    try { const data=JSON.parse(chart.dataset.agentChart);chartLines.push(chartCaptureText(data,{from:Math.max(0,(area.left-box.left)/box.width),to:Math.min(1,(area.left+area.width-box.left)/box.width)})); } catch { /* Leave other selected content available. */ }
  });
  const lines=[];
  const named=new Set();
  let lastGroup=null;
  const append=(group,text)=>{
    if(group===lastGroup)lines[lines.length-1]+=` ${text}`;
    else {lines.push(text);lastGroup=group;}
  };
  const groupFor=element=>{
    const semantic=element.closest('tr,h1,h2,h3,h4,p,li,dt,dd,legend');
    if(semantic)return semantic;
    for(let current=element;current&&current!==root;current=current.parentElement){
      if(['block','flex','grid','inline-flex','inline-grid','table-cell'].includes(getComputedStyle(current).display))return current;
    }
    return element;
  };
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  let node;
  while((node=walker.nextNode())) {
    if(!node.textContent.trim()||node.parentElement?.closest('script,style,textarea,input,select,[data-agent-chart],[hidden],[aria-hidden="true"],[inert]'))continue;
    const range=document.createRange();range.selectNodeContents(node);
    if(![...range.getClientRects()].some(box=>visible(box,node.parentElement)))continue;
    const labelled=node.parentElement.closest('strong[aria-label]');
    if(labelled){if(!named.has(labelled)){named.add(labelled);append(labelled,labelled.getAttribute('aria-label'));}}
    else append(groupFor(node.parentElement),node.textContent.trim().replace(/\s+/g,' '));
    if(lines.join('\n').length>2400)break;
  }
  const content=(chartLines.length?chartLines:lines).join('\n');
  if(content.length<=3000)return content;
  const complete=content.slice(0,2920);
  return complete.slice(0,complete.lastIndexOf('\n'))+'\n[선택 내용이 길어 일부만 전달했습니다. 더 작은 영역으로 나누어 질문해 주세요.]';
}
// 2026-12-08 | 선택 영역이 가장 많이 겹친 화면 구역(data-workspace-sector). 같은 넓이면 안쪽 구역을 고른다.
function regionSector(root, area) {
  if(!root)return null;
  let best=null;
  root.querySelectorAll('[data-workspace-sector]').forEach(element=>{
    if(element.closest('[hidden],[inert]'))return;
    const box=element.getBoundingClientRect();
    const width=Math.min(box.right,area.left+area.width)-Math.max(box.left,area.left);
    const height=Math.min(box.bottom,area.top+area.height)-Math.max(box.top,area.top);
    if(width<=0||height<=0)return;
    const overlap=width*height;
    if(!best||overlap>best.overlap||(overlap===best.overlap&&best.element.contains(element)))best={element,overlap};
  });
  return best?.element.dataset.workspaceSector||null;
}
// 2026-12-08 | 선택 영역에 걸린 가격표 상품(data-workspace-offering = JSON [model, id]). 화면 표시 순서, 중복 없이.
function regionOfferings(root, visible) {
  if(!root)return [];
  const keys=[];
  root.querySelectorAll('[data-workspace-offering],[data-workspace-offerings]').forEach(element=>{
    if(element.closest('[hidden],[inert]'))return;
    if (!visible(element.getBoundingClientRect(), element.parentElement)) return;
    const selected = element.dataset.workspaceOfferings
      ? JSON.parse(element.dataset.workspaceOfferings) : [element.dataset.workspaceOffering];
    for (const key of selected) if (!keys.includes(key)) keys.push(key);
  });
  return keys;
}
function regionModels(root, visible) {
  if (!root) return [];
  return [...new Set([...root.querySelectorAll('[data-agent-model]')]
    .filter(element => visible(element.getBoundingClientRect(), element.parentElement))
    .map(element => element.dataset.agentModel))];
}
export default function SelectionAgentMenu({ onAsk, rootId = 'workspace-prices' }) {
  const [menu,setMenu]=useState(null);
  const [copyState,setCopyState]=useState('');
  const copyTimer=useRef(null);
  useEffect(()=>()=>clearTimeout(copyTimer.current),[]);
  async function copyText(){
    const selected=textRef.current;if(!selected)return;
    try{await navigator.clipboard.writeText(selected);cancel();setCopyState('글씨를 복사했어요.');}
    catch{setCopyState('복사하지 못했어요. 브라우저의 클립보드 권한을 확인해 주세요.');}
    clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>setCopyState(''),3500);
  }
  const [selecting,setSelecting]=useState(false);
  const [area,setArea]=useState(null);
  const [text,setText]=useState('');
  const gesture=useRef(null);
  const areaRef=useRef(null);
  const textRef=useRef('');
  const sectorRef=useRef(null);
  const offeringsRef=useRef([]);
  const modelsRef=useRef([]);
  const panel=useRef(null);
  const cancel=()=>{
    setMenu(null);setSelecting(false);setArea(null);gesture.current=null;areaRef.current=null;textRef.current='';sectorRef.current=null;offeringsRef.current=[];modelsRef.current=[];
    document.body.classList.remove('agent-region-selecting');
  };
  useEffect(()=>{
    cancel();
    const interactive='input,textarea,select,button,a,[contenteditable],[role="button"],[role="slider"],[role="combobox"],.agent-chat,.tool-dock-chrome,.selection-agent-menu,header,nav,[role="banner"]';
    let suppressRowClick = false;
    function consumeDragClick(event) {
      if (suppressRowClick && event.detail > 0) { event.preventDefault(); event.stopPropagation(); }
      suppressRowClick = false;
    }
    const down=event=>{
      if(event.button!==0||event.pointerType==='touch')return;
      const target=event.target instanceof Element?event.target:event.target?.parentElement;
      if(panel.current?.contains(target))return;
      suppressRowClick = false;
      const selectionButton = target?.closest('.comparison-product-detail,.comparison-provider-toggle,.home-model-quote,.favorite-product-select,.favorite-product-shortcut,[data-agent-news] a');
      if(!target?.closest('.gpu-preview-shell')||(target.closest(interactive) && !selectionButton)){cancel();return;}
      cancel();
      const articleLink = target?.closest('[data-agent-news] a');
      if (!selectionButton || articleLink) event.preventDefault();
      gesture.current={x:event.clientX,y:event.clientY,active:false,selectionButton};
      if (!selectionButton || articleLink) target.setPointerCapture?.(event.pointerId);
    };
    const move=event=>{
      const start=gesture.current;if(!start)return;
      if(!start.active&&Math.hypot(event.clientX-start.x,event.clientY-start.y)<6)return;
      event.preventDefault();event.stopPropagation();
      if(!start.active){start.active=true;setSelecting(true);document.body.classList.add('agent-region-selecting');window.getSelection()?.removeAllRanges();}
      const next=bounds(start,{x:Math.max(0,Math.min(innerWidth,event.clientX)),y:Math.max(0,Math.min(innerHeight,event.clientY))});
      areaRef.current=next;setArea(next);
    };
    const up=event=>{
      const start=gesture.current;if(!start||event.button!==0)return;
      suppressRowClick = !!start.selectionButton && start.active;
      gesture.current=null;setSelecting(false);document.body.classList.remove('agent-region-selecting');
      const next=bounds(start,{x:Math.max(0,Math.min(innerWidth,event.clientX)),y:Math.max(0,Math.min(innerHeight,event.clientY))});
      if(!start.active||next.width<12||next.height<12){setArea(null);areaRef.current=null;return;}
      areaRef.current=next;setArea(next);const visible=visibleIntersection(next);const root=document.getElementById(rootId);const content=regionText(root,next,visible);textRef.current=content;sectorRef.current=regionSector(root,next);offeringsRef.current=regionOfferings(root,visible);modelsRef.current=regionModels(root,visible);setText(content);
    };
    const show=event=>{
      const selected=areaRef.current;if(!selected)return;
      const x=event.clientX,y=event.clientY;
      if(x<selected.left||x>selected.left+selected.width||y<selected.top||y>selected.top+selected.height)return;
      event.preventDefault();setMenu({x,y});
    };
    const escape=event=>{if(event.key==='Escape'&&(areaRef.current||gesture.current)){event.preventDefault();event.stopPropagation();cancel();}};
    const dismiss=()=>{if(areaRef.current||gesture.current)cancel();};
    document.addEventListener('click',consumeDragClick,true);
    document.addEventListener('pointerdown',down,true);document.addEventListener('pointermove',move,{capture:true,passive:false});document.addEventListener('pointerup',up,true);
    document.addEventListener('pointercancel',dismiss,true);document.addEventListener('contextmenu',show);document.addEventListener('keydown',escape,true);
    window.addEventListener('scroll',dismiss,true);window.addEventListener('resize',dismiss);window.addEventListener('blur',dismiss);
    return ()=>{
      document.removeEventListener('click',consumeDragClick,true);
      document.removeEventListener('pointerdown',down,true);document.removeEventListener('pointermove',move,true);document.removeEventListener('pointerup',up,true);
      document.removeEventListener('pointercancel',dismiss,true);document.removeEventListener('contextmenu',show);document.removeEventListener('keydown',escape,true);
      window.removeEventListener('scroll',dismiss,true);window.removeEventListener('resize',dismiss);window.removeEventListener('blur',dismiss);document.body.classList.remove('agent-region-selecting');
    };
  },[rootId]);
  useLayoutEffect(()=>{
    if(!menu||!panel.current)return;
    const box=panel.current.getBoundingClientRect();
    panel.current.style.left=`${Math.max(8,Math.min(menu.x,innerWidth-box.width-8))}px`;
    panel.current.style.top=`${Math.max(8,Math.min(menu.y,innerHeight-box.height-8))}px`;
    panel.current.querySelector('button')?.focus({preventScroll:true});
  },[menu]);
  return <>
    {area&&<div className="agent-region-overlay has-area" aria-label="선택한 질문 영역">
      <div className="agent-region-box" style={{left:area.left,top:area.top,width:area.width,height:area.height}}><i/><i/><i/><i/>
        {!selecting&&!menu&&<span className="agent-region-rightclick-hint">우클릭해 오푸냥이에게 물어보세요</span>}
      </div>
    </div>}
    {menu&&<div ref={panel} className="selection-agent-menu" role="menu" aria-label="오푸냥이에게 물어보기" style={{left:menu.x,top:menu.y}}>
      <button type="button" role="menuitem" disabled={!text} onClick={()=>{const selected=textRef.current,sector=sectorRef.current,offeringKeys=offeringsRef.current,models=modelsRef.current;cancel();onAsk(selected,{sector,offeringKeys,models,...(['workspace-favorites','workspace-comparison'].includes(rootId) ? {currency:'USD'} : {})});}}><img className="selection-agent-mascot" src="/assets/story/mascot.svg" width="22" height="22" alt="" draggable="false"/><span>오푸냥이에게 물어보기</span></button>
      <button type="button" role="menuitem" disabled={!text} onClick={copyText}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg><span>글씨 복사</span></button>
      {!text&&<small>텍스트가 있는 영역을 선택해 주세요.</small>}
    </div>}
    {copyState&&<div className="selection-copy-notice" role="status">{copyState}</div>}
  </>;
}
