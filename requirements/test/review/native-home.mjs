// Keep the Allure DOM, typography and chart geometry; project effective counts.
import {arc,pie} from './d3-shape.mjs';
const order=['failed','broken','passed','skipped','unknown'];
const arcPath=arc().innerRadius(40).outerRadius(50).cornerRadius(2).padAngle(0.03);
const slices=pie().value(d=>d.count).padAngle(0.03).sortValues((a,b)=>a-b);
const color={pass:'#31c653',fail:'#ff424c',broken:'#ffc04d',pending_fix:'#e49a38',skip:'#8b7ab7',pending_qa:'#8b7ab7',not_executed:'#a4b8d4',deferred:'#8d98aa'};
const captions={pass:'Passed',fail:'Failed',broken:'Broken',skipped:'Skipped',unknown:'Unknown'};
const templates=new WeakMap();
const ns='http://www.w3.org/2000/svg';

export function projectNativeHome(card,rows,api){
 const counts=api.statusCounts(rows),signature=JSON.stringify(counts);
 if(card.dataset.counts===signature&&card.querySelector('[data-native-home-count]'))return;
 const statistics=card.querySelector('[class*="styles_statistics__"]');
 let template=templates.get(card);
 if(!template){const item=statistics?.querySelector('.metadata-item');if(!item)return;template=item.cloneNode(true);templates.set(card,template);}
 const items=[['','Total',rows.length],...api.statusEntries(rows)];
 statistics.replaceChildren(...items.map(([key,label,count])=>{
  const item=template.cloneNode(true);item.dataset.requirementStatus=key;item.dataset.nativeHomeCount='';
  item.firstElementChild.textContent=captions[key]||label;
  const value=item.querySelector('[data-testid="metadata-value"]'),number=value.querySelector('span'),marker=value.firstElementChild;
  number.textContent=count;number.dataset.requirementCount='';
  marker.style.backgroundColor=color[key]||(key?'#a4b8d4':'#596579');
  return item;
 }));
 const native={total:rows.length,passed:counts.pass||0,failed:(counts.fail||0)+(counts.pending_fix||0),broken:counts.broken||0,unknown:counts.unknown||0};
 native.skipped=native.total-native.passed-native.failed-native.broken-native.unknown;
 const done=native.passed+native.failed+native.broken,rate=done?Math.floor(native.passed/done*10000)/100:0;
 const chart=card.querySelector('[class*="styles_pie__"]'),group=chart?.querySelector('svg g'),sample=group?.querySelector('path');
 if(group&&sample){
  const shape=sample.cloneNode(false),values=slices(order.filter(key=>native[key]).map(status=>({status,count:native[status]})));
  group.replaceChildren(...values.map(value=>{
   const node=shape.cloneNode(false),{status,count}=value.data;node.setAttribute('d',arcPath(value));node.setAttribute('fill','var(--color-status-'+status+'-chart-fill)');node.setAttribute('aria-label',count+' '+status);node.removeAttribute('aria-describedby');node.removeAttribute('data-chart-tooltip-trigger');
   const title=document.createElementNS(ns,'title');title.textContent=count+' '+status;node.append(title);return node;
  }));
  const legend=chart.querySelector('[class*="styles_legend__"]');if(legend){legend.querySelector('b').textContent=rate+'%';legend.setAttribute('aria-label','Success rate: '+rate+'%');legend.removeAttribute('aria-describedby');}
 }
 const status=native.failed?'failed':native.broken?'broken':native.passed?'passed':'skipped';
 const badge=card.querySelector('[class*="styles_reportStatus__"] [class*="styles_status-label__"]');
 if(badge){
  const text=badge.querySelector('[class*="styles_status-label-text__"]');if(text)text.textContent=status;
  const background={failed:color.fail,passed:color.pass,broken:color.broken,skipped:color.not_executed};badge.style.backgroundColor=background[status];badge.style.color=status==='skipped'?'#283241':'#fff';
  const icon=badge.querySelector('[data-testid^="tree-leaf-status-"]');if(icon){
   icon.dataset.testid='tree-leaf-status-'+status;const svg=icon.querySelector('svg'),samplePath=svg?.querySelector('path');
   if(svg&&samplePath){const path=samplePath.cloneNode(false);svg.querySelectorAll('path').forEach(n=>n.remove());const lines=status==='failed'?['M5.6 5.6 10.4 10.4','M10.4 5.6 5.6 10.4']:status==='passed'?['M5 8l2 2 4-4']:['M5 8h6'];
    for(const d of lines){const node=path.cloneNode(false);node.setAttribute('d',d);node.style.stroke='currentColor';svg.append(node);}
    const circle=svg.querySelector('circle');if(circle){circle.style.fill='none';circle.style.stroke='currentColor';}
   }
  }
 }
 card.dataset.counts=signature;
}

const panelShapes=new WeakMap();
// A panel's non-status filters define one population for native and custom counts.
export function projectNativePanel(root,rows,api){
 const counts=api.statusCounts(rows),native={total:rows.length,passed:counts.pass||0,failed:(counts.fail||0)+(counts.pending_fix||0),broken:counts.broken||0,unknown:counts.unknown||0};
 native.skipped=native.total-native.passed-native.failed-native.broken-native.unknown;
 const set=(node,text)=>{if(node&&node.textContent!==String(text))node.textContent=String(text);};
 set(root.querySelector('[data-testid="metadata-item-total"] [data-testid="metadata-value"] span'),rows.length);
 set(root.querySelector('[data-testid="nav-tab-results"] [data-testid="counter"]'),rows.length);
 for(const key of order)set(root.querySelector('[data-testid="metadata-item-'+key+'"] [data-testid="metadata-value"] span:last-child'),native[key]||0);
 const failure=root.querySelector('[data-testid="report-failure-summary"]');
 if(failure){
  set(failure.querySelector('[data-testid="failure-summary-unsuccessful-tests"] [data-testid="counter"]'),native.failed+native.broken);
  const other=[...failure.querySelectorAll('[data-testid="failure-summary-failed-quality-gates"] [data-testid="counter"],[data-testid="failure-summary-global-errors"] [data-testid="counter"]')].some(n=>Number(n.textContent)>0);
  const hidden=!native.failed&&!native.broken&&!other;if(failure.hidden!==hidden)failure.hidden=hidden;
 }
 const chart=root.querySelector('article[class*="styles_chart__"]'),group=chart?.querySelector('svg g'),sample=group?.querySelector('path')||panelShapes.get(group);
 if(group&&sample){
  if(!panelShapes.has(group))panelShapes.set(group,sample.cloneNode(false));
  const values=slices(order.filter(key=>native[key]).map(status=>({status,count:native[status]})));
  const desired=values.map(v=>({d:arcPath(v),fill:'var(--color-status-'+v.data.status+'-chart-fill)',label:v.data.count+' '+v.data.status}));
  const actual=[...group.querySelectorAll('path')].map(p=>({d:p.getAttribute('d'),fill:p.getAttribute('fill'),label:p.getAttribute('aria-label')}));
  if(JSON.stringify(actual)!==JSON.stringify(desired)){
   const template=sample.cloneNode(false);group.replaceChildren(...desired.map(v=>{const node=template.cloneNode(false);node.setAttribute('d',v.d);node.setAttribute('fill',v.fill);node.setAttribute('aria-label',v.label);node.removeAttribute('aria-describedby');node.removeAttribute('data-chart-tooltip-trigger');const title=document.createElementNS(ns,'title');title.textContent=v.label;node.append(title);return node;}));
  }
  const done=native.passed+native.failed+native.broken,rate=done?Math.floor(native.passed/done*10000)/100:0,legend=chart.querySelector('[class*="styles_legend__"]');
  if(legend){set(legend.querySelector('b'),rate+'%');const label='Success rate: '+rate+'%';if(legend.getAttribute('aria-label')!==label)legend.setAttribute('aria-label',label);legend.removeAttribute('aria-describedby');}
 }
}
