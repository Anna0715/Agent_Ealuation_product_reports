/* Business navigation only. Source verdicts, identities and evidence stay intact. */
(() => {
  'use strict';
  const verdict=row=>window.AgentTestBrowser?.verdict(row)??String(row?.reason||'');
  const $=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const sections=[['highlight-ask-ai','划词问AI','划词、消息引用与多选问AI交互','message'],['ai-data-safety','AI安全数据核验','AI读取开关、名单权限、内容隔离与审计','shield'],['custom-fields','自定义字段与修改字段','字段新增、配置、查询与修改，以及任务描述中的图片写入','layers'],['image-analysis','图片分析','Agent直接读取图片、识别内容、读取权限与相关UI','file'],['space-tasks','空间任务','空间、项目与任务业务','layers'],['messages','会话消息','群聊检索与多轮对话','message'],['reports','汇报','日报、周报、月报与分析','report'],['calendar','日历','日程创建、查询与时间语义','calendar'],['automation','自动化任务','定时执行与持续观察','clock'],['general','综合能力','权限、安全与跨源分析','shield']];
  const icons={layers:'M12 3 2 8l10 5 10-5-10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5',message:'M21 11a8 8 0 0 1-8 8H7l-5 3 2-6a8 8 0 1 1 17-5Z',report:'M6 3h9l4 4v14H6V3Zm8 0v5h5M9 12h7M9 16h7',calendar:'M4 5h16v16H4V5Zm3-3v6M17 2v6M4 10h16M8 14h2m4 0h2M8 17h2',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v6l4 2',file:'M6 3h9l4 4v14H6V3Zm8 0v5h5M9 13h7m-7 4h5',shield:'m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6l9-4Zm-4 10 3 3 5-6'};
  const svg=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]||icons.layers}"/></svg>`;
  const params=new URLSearchParams(location.search);
  const env=document.body.dataset.reportEnvironment||document.body.dataset.reviewScope||'test';
  window.AgentReportTime?.canonicalize();
  const newSite=location.pathname.startsWith('/Agent_Ealuation_product_reports/');
  const home=newSite?'https://anna0715.github.io/Agent_Ealuation_product_reports/index.html':null;
  const portal=home?home+'?env='+env:env==='pre'?'https://anna0715.github.io/Agent_report_pre/pre/portal/':'https://anna0715.github.io/Agent_report/ai-assistant/portal/';
  const other=home?home+'?env='+(env==='pre'?'test':'pre'):env==='pre'?'https://anna0715.github.io/Agent_report/ai-assistant/portal/':'https://anna0715.github.io/Agent_report_pre/pre/portal/';
  const combinedSections=(document.body.dataset.reportSectionsTogether||'').split(',').filter(Boolean);
  const requestedSection=params.get('section')==='attachments'?'general':params.get('section')==='field-updates'?'custom-fields':params.get('section');
  let selected=sections.some(s=>s[0]===requestedSection)?requestedSection:'';
  if(combinedSections.includes(selected)&&selected==='custom-fields')selected='';
  let view=params.get('view')|| (selected?'cases':'overview');
  let caseBrowser=null,lastRender=null,attachedCard=null;
  const embedded=params.get('embedded')==='1';if(embedded)document.body.classList.add('rb-embedded');
  if(!['overview','cases','statistics','reviews','all'].includes(view))view='overview';
  const source=document.createElement('main');source.id='module-report-content';
  for(const child of [...document.body.children])if(!['SCRIPT','DIALOG','NOSCRIPT'].includes(child.tagName)&&!['back-to-top','report-startup-status'].includes(child.id)){
    if(child.tagName==='MAIN'){for(const nested of [...child.children])source.appendChild(nested);child.remove();}
    else source.appendChild(child);
  }
  document.body.prepend(source);document.body.classList.add('modular-report');
  const top=document.createElement('div');top.className='report-topbar';
  top.innerHTML=`<a class="report-brand" href="${portal}" aria-label="Agent报告中心"><span class="report-mark" aria-hidden="true"></span><span>Agent <b>Reports</b></span></a><button class="report-back" data-report-view="overview">返回概览</button><label class="report-view-menu">报告 <select aria-label="报告视图" id="report-view-select">${[['cases','用例结果'],['overview','概览'],['statistics','统计与说明'],['reviews','复核与历史'],['all','完整报告']].map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select></label><span class="report-breadcrumb">/ <span id="section-breadcrumb">报告概览</span></span><div class="report-top-actions"><a class="report-home-link" href="${portal}">报告中心</a><div class="report-env-switch" aria-label="执行环境"><a href="${env==='test'?location.pathname:other}" ${env==='test'?'aria-current="page"':''}>TEST</a><a href="${env==='pre'?location.pathname:other}" ${env==='pre'?'aria-current="page"':''}>PRE</a></div></div>`;
  document.body.prepend(top);
  if(newSite&&params.get('embedded')!=='1')window.AgentReportTime?.mount(top.querySelector('.report-top-actions'),{env,context:()=>({section:selected,view,review:document.body.dataset.reviewMode==='edit',caseId:caseBrowser?.selected||'',from:new URLSearchParams(location.search).get('from')||'',to:new URLSearchParams(location.search).get('to')||''})});
  let reviewHost=null;
  const account=document.createElement('button');account.type='button';account.id='report-review-login';account.className='review-account-button';account.textContent='登录复核';
  top.querySelector('.report-env-switch').before(account);
  function openReview(row=null,status=''){
    if(!lastRender)return;
    const base=lastRender[1],url=new URL(document.body.dataset.reviewAssets||'./',document.baseURI);
    reviewHost ||= new window.AgentReviewControls.DialogHost({onSaved:()=>window.dispatchEvent(new Event('focus')),onAuth:()=>window.dispatchEvent(new Event('focus'))});
    reviewHost.open({url:url.href,reportId:base.identity.report_id,digest:base.identity.source_digest,caseId:row?.case_id||'',status,mode:row?'edit':'login'});
  }
  account.onclick=()=>openReview();
  const side=document.createElement('aside');side.className='report-sidebar';
  side.innerHTML=`<p class="sidebar-label">报告导航</p><nav aria-label="报告视图">${[['overview','概览','layers'],['cases','用例结果','file'],['statistics','统计与说明','report'],['reviews','复核与历史','shield'],['all','完整报告','report']].map(([id,name,icon])=>`<button type="button" data-report-view="${id}">${svg(icon)}${name}</button>`).join('')}</nav><p class="sidebar-label">功能模块</p><nav id="section-navigation" aria-label="功能模块"><button data-report-section="" type="button">全部模块 <span data-section-count="all">—</span></button>${sections.map(([id,name,,icon])=>`<button type="button" data-report-section="${id}">${svg(icon)}${name}<span data-section-count="${id}">—</span></button>`).join('')}</nav><a class="report-sidebar-home" href="${portal}">← 返回报告中心</a>`;
  source.before(side);
  const overview=document.createElement('section');overview.id='module-report-overview';
  overview.innerHTML='<div class="module-heading"><div><p class="module-eyebrow">AGENT EVALUATION</p><h2>按功能查看报告</h2><p>选择模块，查看对应的用例、结果与完整执行证据。</p></div><span class="module-env-label">'+env.toUpperCase()+'</span></div><div class="module-cards" id="module-report-cards"></div>';
  source.prepend(overview);
  const caseHeading=document.createElement('section');caseHeading.id='module-case-heading';caseHeading.className='panel';
  caseHeading.innerHTML='<p class="module-eyebrow">CASE RESULTS</p><h2 id="module-case-title">全部用例</h2><p id="module-case-description"></p><div id="module-case-counts" class="module-case-counts"></div><p class="muted">下方用例筛选、索引与证据按所选模块联动；统计与说明页保留整份来源报告的统计口径。</p>';
  source.prepend(caseHeading);
  const moduleSelect=$('filter-module');
  const filters=$('case-results')?.querySelector('.filters'),filterHome=document.createComment('original-case-filters');
  filters?.before(filterHome);
  const browserRoot=document.createElement('div');browserRoot.id='report-result-browser';browserRoot.hidden=true;document.body.appendChild(browserRoot);
  function classify(row){
    const override=window.AgentCaseScope?.override(row);if(override)return override.section;
    const cid=row.case_id||'',m=row.module||'',s=row.suite||'';
    const fw=/^AA-UI-FW-MAC-(\d{3})$/.exec(cid),n=fw?Number(fw[1]):0;
    if(m==='划词问AI'||cid.startsWith('AA-UI-HL-')||['AA-UI-AIS-MAC-001','AA-AIS-TEST-004'].includes(cid)||fw&&([9,10].includes(n)||n>=18&&n<=72||n>=81&&n<=86))return 'highlight-ask-ai';
    if(/AI安全数据核验|AI数据安全|ai_data_safety/i.test(m+' '+s)||cid.startsWith('AA-AIS-'))return 'ai-data-safety';
    if(/自动化|定时|cron|automation/i.test(m+' '+s)||/^AA-(?:PRE-)?(?:AUTO|CRON)-/.test(cid))return 'automation';
    if(/日历|日程/.test(m)||/^AA-(?:PRE-)?CAL-/.test(cid))return 'calendar';
    if(/附件/.test(m+s)||s.includes('attachment'))return 'general';
    if(/汇报|日报|周报|月报|report_agent/.test(m+s))return 'reports';
    if(/空间|项目|任务事实|任务进度|任务提醒|建任务选人|自定义字段|字段修改|评论删除|语义理解\/项目任务/.test(m)||/^AA-(?:ASG|CF[QFDVXS]|UP[TPBCL]|DEL)-/.test(cid))return 'space-tasks';
    if(/群聊|消息|会话消息|短期记忆|多轮|长期记忆与群/.test(m))return 'messages';
    return 'general';
  }
  function counts(rows){
    const c={total:rows.length,pass:0,fail:0,pending:0,unexecuted:0};
    for(const r of rows)c[window.AgentTestBrowser.group(r)]++;
    c.denominator=env==='pre'?c.pass+c.fail+c.pending:c.pass+c.fail;c.rate=c.denominator?100*c.pass/c.denominator:null;
    return c;
  }
  function ring(c){let n=0;const colors=[['pass','#32c85c'],['fail','#ff4b55'],['pending','#f6b94b'],['unexecuted','#acbdd3']];return `conic-gradient(${colors.filter(([k])=>c[k]).map(([k,color])=>{const start=n;n+=c[k]/Math.max(1,c.total)*100;return `${color} ${start}% ${n}%`;}).join(',')||'#e5eaf0 0% 100%'})`;}
  const metric=(label,n,k)=>`<span><i class="module-dot ${k}"></i>${label}<b>${n}</b></span>`;
  function setView(next,section=selected,update=true){
    view=next;selected=section;document.body.dataset.reportView=view;document.body.dataset.reportSection=selected;
    $('report-view-select').value=view;
    const title=sections.find(s=>s[0]===selected)?.[1]||'全部用例';
    $('section-breadcrumb').textContent=selected?title:({overview:'报告概览',cases:'全部用例',statistics:'统计与说明',reviews:'复核与历史',all:'完整报告'})[view];
    $('module-case-title').textContent=title;
    $('module-case-description').textContent=sections.find(s=>s[0]===selected)?.[2]||'包含当前来源报告的所有功能模块。';
    for(const b of side.querySelectorAll('[data-report-view]'))b.setAttribute('aria-current',String(b.dataset.reportView===view));
    for(const b of side.querySelectorAll('[data-report-section]'))b.setAttribute('aria-current',String(b.dataset.reportSection===selected));
    if(update){const url=new URL(location.href);url.searchParams.set('view',view);if(selected)url.searchParams.set('section',selected);else url.searchParams.delete('section');history.replaceState(null,'',url);}
    browserRoot.hidden=view!=='cases';
    if(view==='cases'){if(caseBrowser&&filters)caseBrowser.setControls(filters);refreshBrowser();}
    else{caseBrowser?.release();if(filters&&filterHome.parentNode)filterHome.after(filters);}
  }
  const protocol=window.AICombinedReport;
  if(protocol){
    const summarize=protocol.summary;
    protocol.summary=function(rows,...args){return summarize.call(this,window.AgentCaseScope?.rows(rows)||rows,...args);};
    const render=protocol.renderCases;
    protocol.renderCases=function(rows,...args){
      const archivedCount=args[0]?.rows?.length||rows.length;
      rows=window.AgentCaseScope?.rows(rows)||rows;
      for(const card of document.querySelectorAll('.failure-card'))if(window.AgentCaseScope?.excluded({case_id:card.id.replace(/^failure-(?:test|pre)-/,'')}))card.hidden=true;
      if(selected&&!rows.some(r=>classify(r)===selected)&&requestedSection==='space-tasks'&&rows.some(r=>classify(r)==='custom-fields'))setView('cases','custom-fields');
      lastRender=[rows,...args];updateCards(rows);
      if(archivedCount>rows.length)$('module-case-description').textContent+=' 当前范围已移除 '+(archivedCount-rows.length)+' 条不支持的文件用例，原执行证据和复核记录保留。';
      if(selected==='highlight-ask-ai'&&!rows.some(r=>classify(r)==='highlight-ask-ai'))$('module-case-description').textContent='本报告没有真正的划词问AI执行。消息图片预览与文件重试已重新归类；其他日期的划词记录请在报告中心查看。';
      const result=render.call(this,rows,...args);refreshBrowser();
      if(args[0]?.identity)document.dispatchEvent(new Event('agent-report:view-ready'));
      return result;
    };
  }
  function releaseCard(){
    if(!attachedCard)return;
    const row=lastRender?.[0].find(r=>protocol.anchor(r)===attachedCard.id),target=$(['fail','pending_fix'].includes(row?.status)?'failure-details':'case-evidence');
    if(target)target.appendChild(attachedCard);attachedCard.classList.remove('rb-evidence-card');attachedCard=null;
  }
  const family=r=>{const id=r.case_id||'';for(const [pattern,name]of [[/AA-CFB/,'字段新增与配置'],[/AA-UFB/,'任务与项目字段修改'],[/AA-MRD/,'读取图片'],[/AA-MWR/,'写入图片'],[/AA-FMU/,'客户端交互'],[/AA-CFQ/,'字段查询'],[/AA-CFF/,'百分比字段'],[/AA-CF[CDVXS]/,'字段创建与语义'],[/AA-UPP/,'项目字段修改'],[/AA-UPT/,'任务字段修改'],[/AA-DEL/,'评论删除'],[/AA-.*CAL/,'日历场景'],[/AA-(?:PRE-)?AUTO/,'自动化场景']])if(pattern.test(id))return name;return r.suite||'用例';};
  function reportExecutionFields(row){
    const api=window.AgentTestBrowser;
    return api.executionFields(row,[['环境',env.toUpperCase()],['追问人',row.asker||'未记录'],['实际提问时间',api.time(row.execution_latest_question_at)]]);
  }
  function reportDetail(row,tab,slot){
    const api=window.AgentTestBrowser,[,base,snapshot]=lastRender;
    if(tab==='overview'){
      slot.innerHTML=`<section class="rb-meta-block"><h3>执行信息</h3>${reportExecutionFields(row)}</section><section class="rb-meta-block"><h3>用例信息</h3>${api.fields([['用例编号',row.case_id],...window.AgentTestBrowser.referencePairs(row),['所属模块',row.module],['优先级',row.priority],['失败分类',row.failure_categories?.length?row.failure_categories:['—']]])}</section><section class="rb-description"><h3>当前结论</h3><p data-rb-current-reason></p></section><div class="rb-evidence-slot"></div>`;
      slot.querySelector('[data-rb-current-reason]').textContent=verdict(row)||'未记录判定原因';
      attachEvidence(row,slot);
    }else if(tab==='history'){
      const events=(snapshot?.history||[]).filter(e=>e.case_id===row.case_id);
      slot.innerHTML='<section class="rb-meta-block"><h3>人工复核历史</h3><p class="rb-note">'+(snapshot?'仅展示已保存的真实复核记录；改判不计为新执行。':'登录复核工作区后可读取已有复核历史。')+'</p></section>'+events.map(e=>`<article class="rb-history-item"><time>${api.esc(api.time(e.at))} · r${api.esc(e.revision)}</time><strong>${api.esc(e.actor_name)}</strong><p>${api.esc(e.after?.business_reason||'恢复原始判定')}</p><p>${api.esc(e.before?.business_status||row.original_status||row.status)} → ${api.esc(e.after?.business_status||row.original_status||row.status)}</p></article>`).join('');
      if(snapshot&&!events.length)slot.insertAdjacentHTML('beforeend','<p class="rb-note">本用例没有已保存的人工修改记录。</p>');
      if(row.execution_comparison)slot.insertAdjacentHTML('beforeend',`<details><summary>查看归档的执行对比证据</summary><pre>${api.esc(JSON.stringify(row.execution_comparison,null,2))}</pre></details>`);
    }else if(tab==='retries')slot.innerHTML='<p class="rb-note">当前归档没有可独立展示的重试明细。完整已保存的执行尝试及对比保留在概览证据中；人工复评与修改不计为重试。</p>';
    else if(tab==='attachments')slot.innerHTML='<p class="rb-note">原执行包含的文件、图片及其绑定证据保留在概览的问答与附件表中。当前没有另外归档的截图或附件下载清单。</p>';
    else slot.innerHTML=`<section class="rb-meta-block"><h3>执行环境</h3>${api.fields([['环境',env.toUpperCase()],['追问人',row.asker||'未记录'],['实际提问时间',api.time(row.execution_latest_question_at)]])}</section><p class="rb-note">以上信息来自本次实际执行的归档。</p>`;
  }
  function attachEvidence(row,slot){
    const card=$(protocol.anchor(row));if(!card)return;
    if(attachedCard&&attachedCard!==card)releaseCard();
    card.classList.add('rb-evidence-card');card.hidden=false;slot.querySelector('.rb-evidence-slot')?.appendChild(card);attachedCard=card;
  }
  function refreshBrowser(){
    if(!lastRender||!window.AgentTestBrowser||view!=='cases')return;
    const [rows,,,writable]=lastRender;
    window.AgentTestBrowser.loadReferences(new URL('case-references.json',new URL(document.body.dataset.reviewAssets||'./',document.baseURI)),lastRender[1].identity,refreshBrowser);
    if(!caseBrowser){
      caseBrowser=new window.AgentTestBrowser.ResultBrowser({root:browserRoot,controls:filters,groupBy:r=>[r.module||'用例',family(r)],release:releaseCard,
        detail:reportDetail,refreshDetail:(row,tab,slot)=>{if(tab==='overview'){slot.querySelector('[data-rb-current-reason]').textContent=verdict(row)||'未记录判定原因';const blocks=slot.querySelectorAll('.rb-meta-block');if(blocks[0])blocks[0].innerHTML='<h3>执行信息</h3>'+reportExecutionFields(row);const info=blocks[1];if(info)info.innerHTML='<h3>用例信息</h3>'+window.AgentTestBrowser.fields([['用例编号',row.case_id],...window.AgentTestBrowser.referencePairs(row),['所属模块',row.module],['优先级',row.priority],['失败分类',row.failure_categories?.length?row.failure_categories:['—']]]);attachEvidence(row,slot);}else if(tab==='history')reportDetail(row,tab,slot);},
        statusControl:r=>window.AgentReviewControls?.select(r,{disabled:!!lastRender?.[2]&&lastRender[2].current_actor.role!=='reviewer'}),
        onSelect:id=>{const url=new URL(location.href);url.hash=id?'#'+protocol.anchor(rows.find(r=>r.case_id===id)):'';history.replaceState(null,'',url);}});
    }
    const all=rows.filter(r=>!selected||classify(r)===selected);
    caseBrowser.update(protocol.visibleRows?.()||all,all);
    if(!caseBrowser.selected&&location.hash.startsWith('#failure-')){const target=rows.find(r=>location.hash==='#'+protocol.anchor(r));if(target)caseBrowser.select(target.case_id,false);}
  }
  $('report-view-select').onchange=e=>setView(e.target.value);
  document.addEventListener('agent-report:rendered',event=>{const d=event.detail;lastRender=[d.rows,d.base,d.state,d.writable];account.textContent=d.state?'复核账号':'登录复核';refreshBrowser();});
  browserRoot.addEventListener('change',event=>{
    const select=event.target.closest('[data-inline-review-status]');if(!select)return;
    const row=lastRender?.[0].find(r=>r.case_id===select.dataset.inlineReviewStatus);if(!row)return;
    const selected=select.value;select.value=row.status;openReview(row,selected);
  });
  top.addEventListener('click',e=>{const b=e.target.closest('[data-report-view]');if(b)setView(b.dataset.reportView);});
  for(const event of ['input','change'])document.addEventListener(event,e=>{if(filters?.contains(e.target))queueMicrotask(refreshBrowser);});
  filters?.querySelector('#reset-filters')?.addEventListener('click',()=>{if(caseBrowser)caseBrowser.status='';queueMicrotask(refreshBrowser);});
  if(embedded){
    const send=()=>{if(window.parent!==window)window.parent.postMessage({type:'agent-report:height',height:Math.ceil(browserRoot.scrollHeight)},location.origin);};
    new ResizeObserver(send).observe(browserRoot);
  }
  function updateCards(rows){
    window.AgentBusinessView?.registerRows(rows);
    const available=sections.filter(([id])=>rows.some(r=>classify(r)===id));
    const all=counts(rows);side.querySelector('[data-section-count="all"]').textContent=all.total;
    for(const [id]of sections){const node=side.querySelector(`[data-section-count="${id}"]`),n=rows.filter(r=>classify(r)===id).length;node.textContent=n;node.closest('button').hidden=!n;}
    $('module-report-cards').innerHTML=available.map(([id,name,description,icon])=>{const c=counts(rows.filter(r=>classify(r)===id));return `<button type="button" class="module-card" data-open-section="${id}"><span class="module-card-copy"><span class="module-card-label">${env.toUpperCase()} · ${svg(icon)}</span><strong>${name}</strong><span class="module-card-description">${description}</span><span class="module-state ${c.fail?'failed':c.pending?'pending':c.pass?'passed':'empty'}">${c.fail?'存在失败':c.pending?'待复核':c.pass?'通过':'未执行'}</span></span><span class="module-ring" style="--ring:${ring(c)}"><b>${c.rate===null?'—':c.rate.toFixed(c.rate===100?0:1)+'%'}</b></span><span class="module-card-metrics">${metric('总计',c.total,'total')}${window.AgentTestBrowser.statusEntries(rows.filter(r=>classify(r)===id)).map(([key,label,n])=>metric(label,n,key)).join('')}</span><span class="module-card-open">查看用例 ↗</span></button>`;}).join('');
    const c=counts(rows.filter(r=>!selected||classify(r)===selected));
    $('module-case-counts').innerHTML=metric('用例',c.total,'total')+window.AgentTestBrowser.statusEntries(rows.filter(r=>!selected||classify(r)===selected)).map(([key,label,n])=>metric(label,n,key)).join('');
  }
  window.AgentReportModules={classify,matches:row=>!window.AgentCaseScope?.excluded(row)&&(!selected||classify(row)===selected),counts,get section(){return selected;}};
  const apply=()=>{protocol?.resetPage();if(lastRender)protocol.renderCases(...lastRender);else moduleSelect?.dispatchEvent(new Event('change',{bubbles:true}));window.scrollTo({top:0,behavior:'instant'});};
  side.addEventListener('click',e=>{const button=e.target.closest('button');if(!button)return;if(button.hasAttribute('data-report-section')){if(moduleSelect)moduleSelect.value='';setView('cases',button.dataset.reportSection);apply();}else setView(button.dataset.reportView);});
  overview.addEventListener('click',e=>{const button=e.target.closest('[data-open-section]');if(button){if(moduleSelect)moduleSelect.value='';setView('cases',button.dataset.openSection);apply();}});
  window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#failure-')){const row=lastRender?.[0].find(r=>location.hash==='#'+protocol.anchor(r));setView('cases',row&&selected&&classify(row)!==selected?'':selected);if(row)caseBrowser?.select(row.case_id,false);}});
  if(location.hash.startsWith('#failure-'))view='cases';
  setView(view,selected,combinedSections.includes(requestedSection)&&requestedSection==='custom-fields');
})();
