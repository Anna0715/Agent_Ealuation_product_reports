const dependency=new URL('./evaluation-metrics.mjs',import.meta.url);dependency.search=new URL(import.meta.url).search;
const {summarize,failingMetric,eligible,observation,GROUPS}=await import(dependency);
const versionModule=new URL('./report-version.mjs',import.meta.url);versionModule.search=new URL(import.meta.url).search;
const {mountVersionSwitch}=await import(versionModule);
const helpModule=new URL('./metric-help.mjs',import.meta.url);helpModule.search=new URL(import.meta.url).search;
const {metricLabel,installMetricHelp,describeMetricLabels}=await import(helpModule);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=n=>n===null?'未采集':(n*100).toFixed(1)+'%';
const sec=n=>n===null?'未采集':(n/1000).toFixed(1)+' 秒';
const count=n=>n===null?'未采集':n.toLocaleString('zh-CN',{maximumFractionDigits:0});
const usd=n=>n===null?'未采集':'$'+n.toFixed(4);
export function installEvaluationGraphs({getRows,env,modelReports=null,productReport=false}){
 const root=document.createElement('section');root.id='agent-evaluation-graphs';root.setAttribute('aria-label','Agent评测指标');
 installMetricHelp(root);
 const navigation=document.createElement('nav');navigation.id='agent-evaluation-navigation';navigation.setAttribute('aria-label','测试报告视图');
 const sectionPicker=document.createElement('details');
 sectionPicker.className='eg-section-picker';
 const modules=modelReports?.sections||[];
 const summary=document.createElement('summary'), menu=document.createElement('div');
 summary.setAttribute('aria-label','业务模块（可多选）');
 menu.setAttribute('role','group');menu.setAttribute('aria-label','业务模块');
 sectionPicker.append(summary,menu);
 const inputs=[{name:'全部',id:''},...modules].map(item=>{
  const label=document.createElement('label'),input=document.createElement('input');
  input.type='checkbox';input.value=item.id;label.append(input,item.name);menu.append(label);return input;
 });
 document.addEventListener('pointerdown',e=>{if(!sectionPicker.contains(e.target))sectionPicker.open=false});
 sectionPicker.onkeydown=e=>{if(e.key==='Escape'){sectionPicker.open=false;summary.focus()}};
 menu.onchange=e=>{
  let ids=inputs.filter(x=>x.checked&&x.value).map(x=>x.value);
  if(!e.target.value||ids.length===modules.length)ids=[];
  const u=new URL(location.href);
  for(const k of ['section','metric','metricFailures','resultStatus','modelCase','drill','part','requirements','cases','severity','classification','resolution','transition'])u.searchParams.delete(k);
  if(ids.length)u.searchParams.set('section',ids.join(','));
  history.pushState({...history.state,metricOrigin:null,metricScroll:null},'',u);
  modelReports.syncLocation();mount();
  if(!modelReports.isReport){
   for(let el=root.parentElement;el;el=el.parentElement)if(el.scrollTop)el.scrollTop=0;
   window.scrollTo(0,0);
  }
 };
 const back=document.createElement('a');
 back.className='eg-back-metrics';back.textContent='← 返回指标';
 back.onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  const origin=history.state?.metricOrigin;
  if(origin?.path===location.pathname){history.go(-1-origin.steps);return}
  history.replaceState(history.state,'',back.href);modelReports.syncLocation();mount();
 };
 const reveal=()=>{if(!document.documentElement.dataset.agentLeaving&&['pending','failed'].includes(document.documentElement.dataset.agentStartup))document.documentElement.dataset.agentStartup='ready';};
 const navigate=event=>{
  const link=event.target.closest('a');
  if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target||link.hasAttribute('download'))return;
  const target=new URL(link.href,location.href);
  if(target.origin!==location.origin||target.pathname!==location.pathname||target.hash!=='#charts'||location.hash!=='#charts')return;
  event.preventDefault();history.pushState(history.state,'',target);modelReports?.syncLocation();mount();
 };
 navigation.addEventListener('click',navigate);root.addEventListener('click',navigate);
 window.addEventListener('popstate',()=>{
  modelReports?.syncLocation();mount();
  const pos=history.state?.metricScroll;
  if(pos?.href===location.href)requestAnimationFrame(()=>{
   const area=root.closest('[data-metric-scroll-area]');
   if(area)area.scrollTop=pos.top;
   window.scrollTo(0,pos.y);
  });
 });
 let signature='',lastSummary=null,renderingModel='';
 // The Allure locale is stored per browser, so labels such as “图形” and
 // “Graphs” cannot identify the toolbar button reliably. Find the view
 // trigger next to the stable overview control and never match menu items.
 function nativeViewTrigger(){
  const overview=document.querySelector('[data-testid="overview-link"]');
  for(let anchor=overview;anchor?.parentElement&&anchor.parentElement!==document.body;anchor=anchor.parentElement){
   for(const sibling of anchor.parentElement.children){
    if(sibling===anchor||sibling.contains(overview))continue;
    const button=sibling.matches('button')?sibling:sibling.querySelector(':scope > button');
    if(button&&!button.hasAttribute('data-interactive-menu-item')&&button.querySelector('[class*="styles_dropdownIcon__"]'))return button;
   }
  }
  return null;
 }
 const link=(key,rows)=>{const n=rows.filter(r=>failingMetric(r,key)).length;
  const u=new URL(location.href);u.hash='';u.searchParams.delete('view');u.searchParams.delete('resultStatus');u.searchParams.set('metric',key);u.searchParams.set('metricFailures','1');
  if(modelReports){u.hash='charts';u.searchParams.set('view','cases');u.searchParams.set('models',renderingModel||modelReports.profiles[0]?.id||'');}
  const keys=key==='performance'?['latency_slo','timeout']:key==='cost'?['cost_budget']:GROUPS.find(g=>g[0]===key)?.[2].map(m=>m[0])||[];
  const observed=key==='overall'||rows.some(r=>eligible(r)&&keys.some(k=>observation(r,k)));
  return n?`<a data-metric-failures="${key}" href="${esc(u.pathname+u.search+u.hash)}">查看失败用例 (${n}) ↗</a>`:`<span class="eg-disabled" title="没有已验证属于此指标的失败；不根据失败原因猜测归属">${observed?'查看失败用例 (0)':'失败用例 · 未采集'}</span>`;
 };
 const foot=(key,rows,note)=>`<div class="eg-foot"><span>${esc(note)}</span>${link(key,rows)}</div>`;
 function render(rows,target=root){
  const s=summarize(rows);lastSummary=s;
  const metric=m=>`<div class="eg-metric"><span>${metricLabel(m.id,m.label)}<small class="eg-coverage">已核实 ${m.covered}${m.notApplicable?' · 不适用 '+m.notApplicable:''}${m.unavailable?' · 待补证 '+m.unavailable:''}</small></span><b class="${m.rate===null?'eg-missing':''}" data-metric-id="${esc(m.id)}" title="${esc('已核实 '+m.covered+' 条用例，计分单位 '+m.total+'；不适用 '+m.notApplicable+' 条；待补证 '+m.unavailable+' 条')}">${m.notApplicableOnly?'不适用':pct(m.rate)}</b></div>`;
  const excluded=Object.entries(s.excludedStatuses).map(([key,n])=>(window.AgentTestBrowser?.statusLabel(key)||key)+' '+n).join(' · ');
  let html=(productReport?coreMetrics(s.taskMetrics):'')+`<article class="eg-panel eg-main"><h2>Agent评测结果</h2><p class="eg-sub">${env.toUpperCase()} · ${esc(modelReports?.sectionLabel||'全部业务模块')} · 仅统计已有明确结果的用例</p><div class="eg-overall"><div class="eg-donut" style="--eg-rate:${s.rate===null?0:100*s.rate}%;${s.rate===null?'background:var(--eg-line)':''}" role="img" aria-label="评测通过率 ${s.rate===null?'未采集':pct(s.rate)}"><div><strong>${s.rate===null?'—':pct(s.rate)}</strong><span>评测通过率</span></div></div><div class="eg-counts"><div><span>计入统计</span><b data-metric-total>${s.valid}</b></div><div><span>通过</span><b data-metric-pass>${s.passed}</b></div><div><span>失败 / 待修复</span><b data-metric-fail>${s.failed}</b></div></div></div>${foot('overall',rows,'已排除 '+s.excluded+' 条'+(excluded?'：'+excluded:''))}</article>`;
  for(const group of s.groups){const covered=group.metrics.filter(m=>m.rate!==null).length;
   const complete=s.valid>0&&group.metrics.every(m=>m.unavailable===0),allNA=group.metrics.every(m=>m.notApplicableOnly);
   const badge=allNA?'均不适用':complete?'采集完整':covered?'部分采集 '+covered+'/'+group.metrics.length:'未采集';
   html+=`<article class="eg-panel" data-metric-group="${group.key}"><h2>${group.title}<span class="eg-badge">${badge}</span></h2><div class="eg-values ${group.key==='quality'?'eg-quality':''}">${group.metrics.map(metric).join('')}</div>${foot(group.key,rows,'仅使用独立证据；总通过率不代替子指标')}</article>`;
  }
  const timeoutRows=rows.filter(eligible).filter(r=>observation(r,'timeout'));
  const timeout=timeoutRows.length?timeoutRows.filter(r=>observation(r,'timeout').status==='fail').length/timeoutRows.length:null;
  html+=`<article class="eg-panel"><h2>响应性能<span class="eg-badge">${s.latency.covered?'部分已采集':'未采集'}</span></h2><div class="eg-kpis"><span>平均完整耗时<b>${sec(s.latency.mean)}</b></span><span>P50 完整耗时<b>${sec(s.latency.p50)}</b></span><span>P95 完整耗时<b>${sec(s.latency.p95)}</b></span></div>${histogram(s.latency.bins)}<div class="eg-values">${value('平均首字延迟',sec(s.resources.ttft_ms.mean))}${value('超时率',pct(timeout))}</div>${foot('performance',rows,'耗时样本 '+s.latency.covered+'；P50/P95 按最近秩计算')}</article>`;
  html+=`<article class="eg-panel"><h2>调用成本<span class="eg-badge">${s.resources.cost_usd.covered?'部分已采集':'未采集'}</span></h2><div class="eg-values">${value('输入 Token 总计',count(s.resources.input_tokens.total))}${value('输出 Token 总计',count(s.resources.output_tokens.total))}${value('平均单次用例成本',usd(s.resources.cost_usd.mean))}${value('每成功任务成本（旧口径）',usd(s.resources.per_success_usd))}</div>${foot('cost',rows,'费用样本 '+s.resources.cost_usd.covered+'；完整费用覆盖才计算每成功任务成本（旧口径）')}</article>`;
  const listURL=new URL(location.href);listURL.hash='';listURL.searchParams.set('view','cases');for(const k of ['metric','metricFailures','resultStatus'])listURL.searchParams.delete(k);
  if(modelReports){listURL.hash='charts';listURL.searchParams.set('models',renderingModel||modelReports.profiles[0]?.id||'');}
  html+=`<p class="eg-note">核心指标按真实任务和请求统计：已发问的待复核任务仍在执行分母中；缺证单列。准确、幻觉及召回等以已完成任务为分母。评测通过率及事实条目明细保留各自口径，不能互相替代。<a href="${esc(listURL.pathname+listURL.search+listURL.hash)}">查看全部用例 ↗</a></p>`;
  target.innerHTML=describeMetricLabels(productReport?html:html+coreMetrics(s.taskMetrics));
  const attach=(node,key,part='')=>{
   if(!node)return;
   const u=new URL(listURL);
   for(const k of ['cases','requirements','severity','classification','transition','resolution','modelCase','part'])u.searchParams.delete(k);
   u.searchParams.set('drill',key);
   if(part)u.searchParams.set('part',part);
   node.dataset.drill=key;
   node.tabIndex=0;
   node.setAttribute('role','link');
   node.title='查看对应测试用例';
   const open=e=>{
    if(e.target.closest('button,a,[data-drill]')!==node)return;
    e.preventDefault();
    if(e.ctrlKey||e.metaKey){window.open(u,'_blank','noopener');return}
    if(location.hash!=='#charts'||!modelReports){location.assign(u);return}
    let area=root.parentElement;
    while(area&&area!==document.body&&!(area.scrollHeight>area.clientHeight&&/auto|scroll/.test(getComputedStyle(area).overflowY)))area=area.parentElement;
    if(area)area.dataset.metricScrollArea='';
    const metricScroll={href:location.href,top:area?.scrollTop||0,y:window.scrollY};
    history.replaceState({...history.state,metricScroll},'',location.href);
    const metricOrigin={path:location.pathname,href:location.href,steps:0};
    history.pushState({...history.state,metricOrigin,metricScroll:null},'',u);modelReports.syncLocation();mount();
   };
   node.onclick=open;
   node.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')open(e)};
  };
  const each=(css,fn)=>target.querySelectorAll(css).forEach(fn);
  each('[data-core-metric]',el=>attach(el,el.dataset.coreMetric));
  each('.pm-totals>div',(el,i)=>attach(el,['executed','completion','uncertain'][i],i===1?'yes':''));
  each('.eg-donut',el=>attach(el,'overall'));
  each('.eg-counts>div',(el,i)=>attach(el,['valid','pass','fail'][i]));
  each('[data-metric-id]',el=>attach(el.closest('.eg-metric'),'detail.'+el.dataset.metricId));
  each('.eg-kpis>span',(el,i)=>attach(el,'latency'+i));
  each('.eg-histogram rect',(el,i)=>attach(el,'bin'+i));
  each('.eg-values .eg-metric',el=>{
   if(el.dataset.drill)return;
   const k=el.querySelector('[data-metric-help]')?.dataset.metricHelp;
   if(k)attach(el,({ttft:'ttft_ms',timeout:'detail.timeout',average_cost:'cost_usd',success_cost:'per_success_usd'})[k]||k);
  });
 }
 function mount(){
  // Retire the native view dropdown while keeping the surrounding Allure toolbar.
  const nativeMenu=nativeViewTrigger();
  if(nativeMenu){
   nativeMenu.dataset.agentNativeViewMenu='';
   nativeMenu.hidden=true;
   nativeMenu.style.setProperty('display','none','important');
   if(navigation.nextElementSibling!==nativeMenu)nativeMenu.before(navigation);
  }
  modelReports?.mount(navigation);
  if(location.hash==='#timeline'){location.replace(location.pathname+location.search+'#charts');return;}
  const active=location.hash==='#charts';document.body.classList.toggle('agent-evaluation-charts',active);
  const reportURL=new URL(location.href);reportURL.hash='';reportURL.searchParams.set('view','cases');
  if(modelReports){reportURL.hash='charts';reportURL.searchParams.set('models',modelReports.key);}
  const metricsURL=new URL(location.href);metricsURL.hash='charts';metricsURL.searchParams.delete('view');metricsURL.searchParams.delete('metric');metricsURL.searchParams.delete('metricFailures');metricsURL.searchParams.delete('resultStatus');
  if(modelReports)metricsURL.searchParams.set('models',modelReports.key);
  for(const key of ['drill','part','modelCase'])metricsURL.searchParams.delete(key);
  const showingReport=modelReports?modelReports.isReport:!active;
  const links=(modelReports?.multi||modelReports?.unavailable?'':`<a data-evaluation-view="report" href="${esc(reportURL.pathname+reportURL.search+reportURL.hash)}"${showingReport?' aria-current="page"':''}>测试报告</a>`)+`<a data-evaluation-view="metrics" href="${esc(metricsURL.pathname+metricsURL.search+metricsURL.hash)}"${!showingReport?' aria-current="page"':''}>评测指标</a>`;
  if(navigation.dataset.markup!==links){navigation.innerHTML=links;navigation.dataset.markup=links;}
  mountVersionSwitch(navigation);
  const params=new URLSearchParams(location.search);
  if(modules.length){
   if(sectionPicker.parentElement!==navigation)navigation.append(sectionPicker);
   const selected=new Set((params.get('section')||'').split(','));
   for(const input of inputs)input.checked=selected.has(input.value);
   const title=modelReports.sectionLabel||'全部';
   const label='模块：'+(selected.size>1?selected.size+' 项':title);
   if(summary.textContent!==label)summary.textContent=label;
   if(summary.title!==title)summary.title=title;
  }
  const overview=document.querySelector('[data-testid="overview-link"]');
  const fromMetric=showingReport&&modelReports&&(params.has('drill')||params.has('metricFailures')||history.state?.metricOrigin);
  if(overview){
   overview.classList.toggle('eg-overview-hidden',!!fromMetric);
   if(fromMetric){
    const origin=history.state?.metricOrigin;
    const href=origin?.path===location.pathname?origin.href:metricsURL.href;
    if(back.href!==href)back.href=href;
    if(overview.previousElementSibling!==back)overview.before(back);
   }else back.remove();
  }
  if(!active){root.remove();modelReports?.detachReport();document.body.classList.remove('agent-model-report');return;}
  const native=document.querySelector('[class*="styles_grid__"]');
  if(!native)return;
  native.dataset.agentNativeCharts='';
  const container=native.parentElement;
  document.body.classList.toggle('agent-model-report',!!modelReports?.isReport);
  if(modelReports?.unavailable){root.innerHTML='<p class="eg-note">当前环境没有所选模型的真实评测报告，请在顶部选择已有报告的模型。</p>';if(root.parentElement!==container)native.before(root);reveal();return;}
  if(modelReports?.isReport){root.remove();modelReports.renderReport(container);reveal();return;}
  modelReports?.detachReport();
  if(modelReports){
   const profiles=modelReports.profiles;
   const populations=profiles.map(p=>({profile:p,rows:modelReports.rows(p.id)}));
   const next=JSON.stringify([modelReports.key,modelReports.sectionLabel,populations.map(v=>v.rows.map(r=>[r.case_id,r.current_status||r.status,r.current_reason,r.latency_ms,r.evaluation_metrics]))]);
   if(next!==signature||!root.children.length){signature=next;root.replaceChildren();root.classList.toggle('eg-comparison',modelReports.multi);root.style.setProperty('--eg-model-columns',profiles.length);
    const summaries={};
    if(modelReports.multi){const sets=populations.map(v=>new Set(v.rows.filter(eligible).map(r=>r.case_id)));const common=[...sets[0]].filter(id=>sets.every(set=>set.has(id))).length;const note=document.createElement('p');note.className='eg-note eg-comparison-scope';note.textContent='每列按该模型的最新累计结果独立统计；各列样本范围可能不同，共同有效用例 '+common+' 条。';root.append(note);}
    for(const {profile,rows}of populations){
     const column=document.createElement('section');column.className='eg-model-column';column.dataset.model=profile.id;
     column.innerHTML=`<header class="eg-model-heading"><strong>${esc(profile.label)}</strong><span>版本：${esc(profile.latest_version||'未采集')}</span><span>最新执行：${profile.latest_execution_at?esc(window.AgentTestBrowser.time(profile.latest_execution_at)):'实际执行时间未采集'}</span></header>`;
     const chartset=document.createElement('div');chartset.className='eg-model-chartset';renderingModel=profile.id;render(rows,chartset);summaries[profile.id]=lastSummary;column.append(chartset);root.append(column);
    }
    lastSummary={models:summaries};renderingModel='';
   }
   if(root.parentElement!==container)native.before(root);reveal();return;
  }
  const rows=getRows(),next=JSON.stringify(rows.map(r=>[r.case_id,r.current_status||r.status,r.latency_ms,r.evaluation_metrics]));
  if(next!==signature){signature=next;render(rows);}
  if(root.parentElement!==container)native.before(root);reveal();
 }
 return {mount,get summary(){return lastSummary},root};
}
function value(label,text){return `<div class="eg-metric"><span>${label}</span><b class="${text==='未采集'?'eg-missing':''}">${text}</b></div>`;}
function histogram(counts){
 const max=Math.max(1,...counts),labels=['<30','30–60','60–120','120–300','≥300'];
 if(!counts.some(Boolean))return '<p class="eg-sub">没有可核验的完整耗时记录。</p>';
 return `<svg class="eg-histogram" viewBox="0 0 580 180" role="img" aria-label="完整回答耗时分布；横轴耗时秒，纵轴用例数"><text x="4" y="13">用例数</text>${[0,.5,1].map(f=>`<line x1="45" x2="565" y1="${140-f*105}" y2="${140-f*105}"/><text x="37" y="${144-f*105}" text-anchor="end">${Math.round(max*f)}</text>`).join('')}${counts.map((n,i)=>{const x=67+i*102,h=n/max*105;return `<rect x="${x}" y="${140-h}" width="46" height="${h}" rx="5"/><text x="${x+23}" y="${133-h}" text-anchor="middle">${n}</text><text x="${x+23}" y="158" text-anchor="middle">${labels[i]}</text>`;}).join('')}<text x="565" y="177" text-anchor="end">完整耗时（秒）</text></svg>`;
}

export function coreMetrics(summary){
 const lookup=new Map(summary.metrics.map(m=>[m.id,m]));
 const lower=['task_hallucination','task_unauthorized','recall_incomplete','request_p95','achievement_cost'];
 const labels={achievement:'达标率 · 北极星',request_p95:'P95 耗时',achievement_cost:'达标任务平均成本'};
 const chip=(s,t='')=>'<span class="pm-chip '+t+'">'+esc(s)+'</span>';
 function card(id){
  const m=lookup.get(id);
  if(!m)return '';
  const star=id==='achievement',rate=m.rate??m.sampleRate,partial=m.rate==null&&rate!=null;
  const ratio=rate!=null,den=partial?m.covered:m.denominator;
  let val=ratio?(100*rate).toFixed(1):'—',unit=ratio?'%':'',color='neutral',badge='',foot='',extra='',bar='';
  const count=m.numerator+' / '+den;
  if(ratio){
   if(id==='task_unauthorized')color=m.numerator?'bad':'good';
   else if(lower.includes(id))color=rate<=.01?'good':rate<=.1?'warn':'bad';
   else color=rate>=(star?.7:.9)?'good':rate>=.7?'warn':'bad';
   if(partial)color='neutral';
   foot=count;
   if(['achievement','completion','task_accuracy','tool_recall','timeliness'].includes(id)){
    bar='<div class="pm-track"><i style="width:'+Math.min(100,100*rate)+'%"></i>'+(star?'<span>目标 70%</span>':'')+'</div>';
   }
   if(star){
    const gap=(rate-.7)*100;
    extra='<small>距目标 '+(gap>0?'+':'')+gap.toFixed(1)+'pp · 较上轮 —</small>';
    foot=count+' 任务计入分子<span>'+ (partial?'部分采集':'已采集')+' · 已核验 '+m.covered+'/'+m.denominator+'</span>';
   }
   if(id==='task_unauthorized')foot+=chip('红线 = 0，零容忍','bad');
   if(id==='timeliness'&&den<30)badge=chip('小样本 n='+den,'warn');
   if(partial&&m.unavailable>0)badge+=chip('样本 · 待补证 '+m.unavailable,'warn')+(m.lower!=null?chip('全量范围 '+pct(m.lower)+'–'+pct(m.upper)):'');
  }else if(id==='readability'){
   if(m.mean!=null){val=m.mean.toFixed(2);unit=' / 5 分';color=m.mean>=4?'good':m.mean>=3?'warn':'bad'}
   badge=chip('人工抽查 '+m.manualReviewed+'/'+m.denominator+' · '+(m.manualCoverage==null?'—':Number((m.manualCoverage*100).toFixed(1))+'%'),m.manualSampleMet?'good':'warn');
   if(!m.manualSampleMet)badge+=chip('目标 ≥10%');
   foot='已核验 '+m.covered+' / '+m.denominator+(m.unavailable?' · 待补证 '+m.unavailable:'');
  }else if(id==='request_p95'){
   if(m.ms!=null){val=(m.ms/1000).toFixed(1);unit=' 秒'}
   badge=chip('未设阈值');foot='计时 '+m.covered+' / '+m.denominator+' 个请求';
  }else if(id==='achievement_cost'){
   const amount=m.mean??m.sampleMean;
   if(amount!=null)val='$'+amount.toFixed(2);
   if(m.mean==null){
    badge=chip('样本 '+m.sampleCount+'/'+m.denominator+' · 达标 '+m.samplePassed,'warn');
    if(m.unavailable>0)badge+=chip('费用待补证 '+m.unavailable);
    if(m.covered>m.sampleCount)badge+=chip('达标待确认 '+(m.covered-m.sampleCount));
   }
   foot=m.tokenEstimate!=null?m.estimateCount+' 条 Token 估算 $'+m.tokenEstimate.toFixed(2):'完整费用 '+m.covered+' / '+m.denominator;
  }else if(id==='stability_all'){
   badge=chip('待重复执行');foot='已满足重复核验 0 / '+m.denominator;
  }else foot='已核验 '+m.covered+' / '+m.denominator;
  if(!m.covered&&!m.estimateCount && id!=='stability_all'){badge=chip('未采集');foot=m.denominator?'已核验 0 / '+m.denominator:'暂无适用样本'}
  if(m.caseMean){
   val=ratio?(100*rate).toFixed(2):'—';
   badge=m.unavailable?chip('待补证 '+m.unavailable,'warn'):'';
   foot='<span>均值 · '+m.covered+' 例</span>'+
    (m.unneeded?'<span>无需找回 '+m.unneeded+'</span>':'')+
    (m.empty?'<span>未召回 '+m.empty+'</span>':'');
  }
  if(m.completionUnknown>0)badge+=chip('完成状态待确认 '+m.completionUnknown,'warn');
  const tag=star?chip(partial?'部分采集':!ratio?'数据不足':color==='good'?'达标':'不达标',color):lower.includes(id)?'<span class="pm-down" title="越低越好">↓</span>':'';
  return '<div class="pm-card '+color+(star?' pm-star':'')+'" data-core-metric="'+id+'"><div class="pm-label">'+metricLabel(id,labels[id]||m.name)+tag+'</div><div class="pm-number"><b data-core-value="'+id+'">'+val+'<span>'+unit+'</span></b>'+extra+'</div><div class="pm-tags">'+badge+'</div>'+(star?bar:'')+'<div class="pm-foot">'+(star?'':bar)+foot+'</div></div>';
 }
 const group=(title,ids)=>'<div class="pm-group"><h3>'+title+'</h3><div class="pm-cards">'+ids.map(card).join('')+'</div></div>';
 const total=(label,n)=>'<div>'+label+'<b>'+n+'</b></div>';
 return '<article class="pm-board eg-core-panel"><div class="pm-head"><div><h2>核心产品评测指标</h2>任务级指标，不使用事实条目数替代</div><div class="pm-totals">'+total('真实执行',summary.executed)+total('已确认完成',summary.completed)+total('完成状态待确认',summary.completionUnknown)+'</div></div>'+
 '<div class="pm-key" title="颜色仅作展示参考。达标率目标 70%，越权率红线为 0。其他正向比例以 90% 和 70% 分档，反向比例以 1% 和 10% 分档，可读性以 4 分和 3 分分档。"><span class="good">达标</span><span class="warn">临界</span><span class="bad">不达标</span><span>数据不足</span>↓ 越低越好</div>'+
 group('任务质量',['achievement','completion','task_accuracy','product_precision','product_recall'])+group('可靠与安全',['task_hallucination','task_unauthorized','recall_incomplete','tool_recall'])+
 '<div class="pm-bottom">'+group('体验',['readability','timeliness'])+group('效率与稳定',['request_p95','achievement_cost','stability_all'])+'</div></article>';
}

