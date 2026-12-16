/* Dated report catalog. No business execution, judging or anonymous review reads. */
(() => {
  'use strict';
  const verdict=row=>window.AgentTestBrowser?.verdict(row)??String(row?.reason||'');
  const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const params=new URLSearchParams(location.search),env=params.get('env')==='pre'?'pre':'test';
  const time=window.AgentReportTime;
  document.body.dataset.reportEnvironment=env;
  const initialTime=time.initialRange(params);
  let start=initialTime.from,end=initialTime.to;
  let section=params.get('section')==='attachments'?'general':params.get('section')==='field-updates'?'custom-fields':params.get('section')||'',page=1,tab='cases',catalog=null,auth=null,config=null,uiDefinitions=null,caseBrowser=null,selectedCase=params.get('case')||'';
  let syncing=false,syncError='',catalogReports=[],allRows=[];const snapshots=new Map();
  let reviewHost=null,caseIdFilter=null;
  const caseIds=new Set((params.get('case_ids')||'').split(',').filter(Boolean));
  const label={pass:'通过',fail:'失败',skip:'待复核',pending_qa:'待 QA 复核',pending_fix:'待修复',deferred:'延期',not_executed:'未执行',local_fixture_pass:'本地回放',timeout:'超时'};
  const icons={layers:'M12 3 2 8l10 5 10-5-10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5',message:'M21 11a8 8 0 0 1-8 8H7l-5 3 2-6a8 8 0 1 1 17-5Z',report:'M6 3h9l4 4v14H6V3Zm8 0v5h5M9 12h7M9 16h7',calendar:'M4 5h16v16H4V5Zm3-3v6M17 2v6M4 10h16M8 14h2m4 0h2',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v6l4 2',file:'M6 3h9l4 4v14H6V3Zm8 0v5h5M9 13h7m-7 4h5',shield:'m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6l9-4Zm-4 10 3 3 5-6'};
  const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]||icons.layers}"/></svg>`;
  const group=r=>window.AgentTestBrowser.group(r);
  const rate=c=>c.denominator?100*c.pass/c.denominator:null;
  const rateText=c=>rate(c)===null?'—':rate(c).toFixed(rate(c)===100?0:1)+'%';
  function counts(rows){const c={total:rows.length,pass:0,fail:0,pending:0,unexecuted:0};for(const r of rows)c[group(r)]++;c.denominator=env==='pre'?c.pass+c.fail+c.pending:c.pass+c.fail;return c;}
  function ring(c){let previous=0;return 'conic-gradient('+[['pass','#32c85c'],['fail','#ff4b55'],['pending','#f6b94b'],['unexecuted','#acbdd3']].filter(([k])=>c[k]).map(([k,color])=>{const begin=previous;previous+=100*c[k]/Math.max(1,c.total);return `${color} ${begin}% ${previous}%`;}).join(',')+')';}
  const metric=(name,n,k)=>`<span><i class="dot ${k}"></i>${name}<b>${n}</b></span>`;
  function parameters(){const q=new URLSearchParams({env});if(start)q.set('from',start);else q.set('from','');if(end)q.set('to',end);else q.set('to','');if(section)q.set('section',section);if(section&&selectedCase)q.set('case',selectedCase);if(caseIds.size)q.set('case_ids',[...caseIds].join(','));return q;}
  function updateURL(){const url=new URL(location.href);url.search=parameters().toString();history.replaceState(null,'',url);for(const e of ['test','pre']){const q=parameters();q.set('env',e);$('env-'+e).href='index.html?'+q;$('env-'+e).setAttribute('aria-current',e===env?'page':'false');}}
  function selectedReports(){return time.filtered(catalog.reports,start,end);}
  function currentRows(reports){
    const chosen=new Map();
    const manual=new Map();
    for(const snapshot of snapshots.values())for(const row of snapshot.cases){
      const previous=manual.get(row.case_id);
      if(row.version>0&&(!previous||Date.parse(row.updated_at)>Date.parse(previous.updated_at)))manual.set(row.case_id,row);
    }
    for(const report of reports)for(const original of report.cases){
      if(window.AgentCaseScope?.excluded(original))continue;
      const saved=manual.get(original.case_id),override=saved?.override;
      const restored=saved?.version>0&&override===null?(original.original_ai_review||original):original;
      const rawRow={...original,...restored,...(override?{status:override.business_status,reason:override.business_reason,failure_categories:override.failure_categories,reviewed:true}:{}),report};
      const row=window.AgentCaseScope?.present(rawRow)||rawRow;
      const previous=chosen.get(row.case_id),at=Date.parse(row.executed_at||'')||0,priorAt=Date.parse(previous?.executed_at||'')||0;
      // A report publication / judge time never outranks a later business question.
      if(!previous||at>priorAt||(at===priorAt&&report.generated_at>previous.report.generated_at))chosen.set(row.case_id,row);
    }
    return [...chosen.values()];
  }
  function stateLabel(c){return c.fail?['fail','存在失败']:c.pending?['pending','待复核']:c.pass?['pass','通过']:['unexecuted','未执行'];}
  function sourceURL(report,review=false,caseId=null){
    return time.url(report,{review,section,caseId,from:start,to:end});
  }
  function render(){
    if(!catalog)return;
    catalogReports=selectedReports();allRows=currentRows(catalogReports);updateURL();
    const current=catalog.sections.find(s=>s.id===section);if(!current)section='';
    document.body.classList.toggle('portal-split',!!current&&tab==='cases'&&catalogReports.length>0);
    $('page-title').textContent=current?current.name:'按功能查看报告';
    $('range-caption').textContent=`${env.toUpperCase()} 环境 · ${time.label(start,end)}（东京时间） · ${catalogReports.length} 份报告`;
    $('report-total').textContent=`${allRows.length} 条用例 · ${catalogReports.length} 份报告`;
    $('date-label').textContent=!start&&!end?'全部历史':start===time.presets('30').from&&end===time.presets('30').to?'近 30 天':start===time.presets('7').from&&end===time.presets('7').to?'近 7 天':time.label(start,end);
    $('start-date').value=start;$('end-date').value=end;
    for(const b of document.querySelectorAll('[data-days]')){const preset=time.presets(b.dataset.days);b.setAttribute('aria-pressed',String(start===preset.from&&end===preset.to));}
    updateTimeChoices();
    $('all-modules').hidden=!current;$('module-breadcrumb').textContent=current?' / '+current.name:'功能模块';
    $('module-grid').hidden=!!current;$('module-detail').hidden=!current||!catalogReports.length;
    $('empty-state').hidden=!!catalogReports.length;
    const unclocked=allRows.filter(r=>group(r)!=='unexecuted'&&!r.executed_at).length;
    $('coverage-note').textContent=unclocked?`${unclocked} 条历史用例缺少实际发问时刻，其执行时间显示“未记录”；保留来源报告，不将发布日期当作执行日期。`:'当前已执行用例均可从来源追溯实际执行时刻。';
    $('module-grid').innerHTML=catalog.sections.map(s=>{
      if(s.kind==='ui_definitions'){
        const cases=uiDefinitions.cases.filter(c=>c.platform==='mac'),executed=allRows.filter(r=>r.case_id.startsWith('AA-UI-')&&group(r)!=='unexecuted').length;
        return `<a class="module-card" data-ui-entry="mac" href="ui-tests.html?${parameters()}" aria-label="E2E tests(mac)，${cases.length} 条Mac用例定义"><span class="card-copy"><span class="card-eyebrow">MAC · UI AUTOMATION</span><strong>${s.name}</strong><span class="description">${s.description}</span><span class="state unexecuted">${executed?'已关联执行报告':'用例定义'}</span><span class="card-meta">${uiDefinitions.cases.length} 条定义 · 支持 mac / ios 筛选</span></span><span class="ring ring-empty" style="--ring:#acbdd3"><b>—</b></span><span class="card-metrics">${metric('Mac用例',cases.length,'total')}${metric('已执行',executed,'total')}${metric('待确认',cases.filter(c=>c.automation_condition.startsWith('待产品')).length,'pending')}</span><span class="card-open">查看用例与执行报告</span></a>`;
      }
      if(!catalogReports.length)return '';
      const own=allRows.filter(r=>r.section===s.id),c=counts(own),reports=catalogReports.filter(r=>r.modules[s.id]);
      const state=c.total?stateLabel(c):['empty','暂无报告'];
      const latest=reports.map(r=>r.date).sort().at(-1)||'—';
      return `<button class="module-card ${c.total?'':'empty-module'}" data-section="${s.id}" aria-label="${s.name}，${c.total} 条用例"><span class="card-copy"><span class="card-eyebrow">${env.toUpperCase()} · ${svg(s.icon)}</span><strong>${s.name}</strong><span class="description">${s.description}</span><span class="state ${state[0]}">${state[1]}</span><span class="card-meta"><span>${svg('file')}${reports.length} 份报告</span><span>最近 ${latest}</span></span></span><span class="ring ${c.total?'':'ring-empty'}" style="--ring:${c.total?ring(c):'#e7edf2'}"><b>${rateText(c)}</b></span><span class="card-metrics">${metric('总计',c.total,'total')}${window.AgentTestBrowser.statusEntries(own).map(([key,label,n])=>metric(label,n,key)).join('')}</span><span class="card-open">查看模块 ↗</span></button>`;
    }).join('');
    if(current){
      $('detail-title').textContent=current.name;$('detail-description').textContent=current.description;
      const rows=allRows.filter(r=>r.section===section),c=counts(rows);
      $('detail-stats').innerHTML=[['用例总计',c.total],['通过',c.pass],['失败',c.fail],['待复核',c.pending],['未执行 / 延期',c.unexecuted],['通过率',rateText(c)]].map(([k,v])=>`<span>${k}<b>${v}</b></span>`).join('');
      options('case-priority',rows.map(r=>r.priority));options('case-submodule',rows.map(r=>r.module));
      renderCases();renderReports();
    }
    $('cloud-state').textContent=syncError?'同步异常 · 保留上次数据':snapshots.size?`已同步 ${catalogReports.filter(r=>snapshots.has(r.id)).length} 份复核`:'原始快照';
    $('cloud-state').title=syncError||'已保存的复核才会影响统计；未登录时显示原始快照。';
    $('review-login').textContent=auth?.authenticated?'复核账号':'登录复核';
  }
  function options(id,values){const el=$(id),value=el.value;el.querySelectorAll('option:not(:first-child)').forEach(n=>n.remove());for(const v of [...new Set(values.filter(Boolean))].sort())el.add(new Option(v,v));el.value=value;if(el.selectedIndex<0)el.selectedIndex=0;}
  function renderCases(){
    if(!caseIdFilter){const root=document.createElement('details');root.id='case-number-filter';$('cases-pane').querySelector('.case-filters').insertBefore(root,$('case-status'));caseIdFilter=new window.AgentTestBrowser.CaseIdFilter(root,ids=>{caseIds.clear();ids.forEach(id=>caseIds.add(id));page=1;updateURL();renderCases();});caseIdFilter.setSelected(caseIds);}
    caseIdFilter.setRows(allRows.filter(r=>r.section===section));
    const statusSelect=$('case-status'),previousStatus=statusSelect.value;
    statusSelect.innerHTML='<option value="">全部状态</option>'+window.AgentTestBrowser.statusEntries(allRows.filter(r=>r.section===section)).map(([key,label])=>'<option value="'+esc(key)+'">'+esc(label)+'</option>').join('');
    if(previousStatus&&!Array.from(statusSelect.options).some(o=>o.value===previousStatus))statusSelect.add(new Option(window.AgentTestBrowser.statusLabel(previousStatus)+'（0）',previousStatus));
    statusSelect.value=previousStatus;
    const terms=$('case-search').value.trim().toLowerCase(),status=$('case-status').value,priority=$('case-priority').value,module=$('case-submodule').value;
    const rows=allRows.filter(r=>r.section===section&&(!caseIds.size||caseIds.has(r.case_id))&&(!status||window.AgentTestBrowser.statusKey(r)===status)&&(!priority||r.priority===priority)&&(!module||r.module===module)&&(!terms||[r.case_id,r.title,r.scenario,r.reason,verdict(r),r.asker].join(' ').toLowerCase().includes(terms))).sort((a,b)=>a.case_id.localeCompare(b.case_id,'en',{numeric:true}));
    const pages=Math.max(1,Math.ceil(rows.length/20));page=Math.min(Math.max(1,page),pages);
    $('case-rows').innerHTML=rows.slice((page-1)*20,page*20).map(r=>{
      const status=r.status==='skip'&&['not_executed','local_fixture_pass','timeout'].includes(r.kind)?r.kind:r.status;
      return `<tr data-case-id="${esc(r.case_id)}"><td><a href="${esc(sourceURL(r.report,false,r.case_id))}">${esc(r.case_id)}</a><br><small>${esc(r.module)}</small></td><td><strong>${esc(r.scenario||r.title)}</strong><p>${esc(verdict(r))}</p></td><td>${esc(r.asker||'未记录')}</td><td>${esc(r.priority||'—')}</td><td><span class="state ${group(r)}">${label[status]||esc(status)}</span></td><td>${esc(r.report.date)}<br><small>${r.executed_at?'执行 '+esc(new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Tokyo',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(r.executed_at))):group(r)==='unexecuted'?'未执行':'执行时间未记录'}</small></td><td><a href="${esc(sourceURL(r.report,false,r.case_id))}">证据</a><a href="${esc(sourceURL(r.report,true,r.case_id))}">复核</a></td></tr>`;
    }).join('')||'<tr><td colspan="7" style="text-align:center;padding:40px;color:#9ca7b6">没有匹配用例</td></tr>';
    $('case-count').textContent=`${rows.length} 条匹配用例`;$('page-label').textContent=`${page} / ${pages}`;$('previous-page').disabled=page<=1;$('next-page').disabled=page>=pages;
    renderBrowser(rows,allRows.filter(r=>r.section===section));
  }
  function renderBrowser(rows,all){
    if(!caseBrowser){
      const root=document.createElement('div');root.id='portal-result-browser';$('cases-pane').prepend(root);
      caseBrowser=new window.AgentTestBrowser.ResultBrowser({root,controls:$('cases-pane').querySelector('.case-filters'),groupBy:r=>[r.module||catalog.sections.find(s=>s.id===section)?.name||'用例',r.suite||'业务用例'],
        detail:portalDetail,refreshDetail:(row,tab,slot)=>{if(tab==='overview'){const reason=slot.querySelector('[data-current-reason]');if(reason)reason.textContent=verdict(row)||'未记录判定原因';const blocks=slot.querySelectorAll('.rb-meta-block');if(blocks[0])blocks[0].innerHTML='<h3>执行信息</h3>'+portalExecutionFields(row);const info=blocks[1];if(info)info.innerHTML='<h3>用例信息</h3>'+window.AgentTestBrowser.fields([['用例编号',row.case_id],...window.AgentTestBrowser.referencePairs(row),['所属模块',row.module],['优先级',row.priority],['失败分类',row.failure_categories?.length?row.failure_categories:['—']]]);}else if(tab==='history')portalDetail(row,tab,slot);},
        statusControl:r=>window.AgentReviewControls?.select(r,{disabled:!!snapshots.get(r.report.id)&&snapshots.get(r.report.id).current_actor.role!=='reviewer'||!!syncError,title:auth?.authenticated?'选择结果后填写理由并提交复核':'选择结果后登录并提交复核'}),
        action:r=>`<a href="${esc(sourceURL(r.report,false,r.case_id))}">完整报告</a>`,
        onSelect:id=>{selectedCase=id;updateURL();}});
    }
    caseBrowser.update(rows,all);if(selectedCase&&!caseBrowser.selected)caseBrowser.select(selectedCase,false);
  }
  function portalExecutionFields(row){
    const api=window.AgentTestBrowser;
    return api.executionFields(row,[['环境',env.toUpperCase()],['追问人',row.asker||'未记录'],['报告生成时间',time.format(row.report.generated_at)],['实际提问时间',api.time(row.executed_at)]]);
  }
  function portalDetail(row,tab,slot){
    const api=window.AgentTestBrowser;
    if(tab==='overview'){
      slot.innerHTML=`<section class="rb-meta-block"><h3>执行信息</h3>${portalExecutionFields(row)}</section><section class="rb-meta-block"><h3>用例信息</h3>${api.fields([['用例编号',row.case_id],...window.AgentTestBrowser.referencePairs(row),['所属模块',row.module],['优先级',row.priority],['失败分类',row.failure_categories?.length?row.failure_categories:['—']]])}</section><section class="rb-description"><h3>当前结论</h3><p data-current-reason></p></section><p class="rb-evidence-loading rb-note">正在读取完整问答、预期结果、执行过程与工具耗时…</p>`;
      slot.querySelector('[data-current-reason]').textContent=verdict(row)||'未记录判定原因';
      const frame=document.createElement('iframe'),url=new URL(sourceURL(row.report,false,row.case_id));url.searchParams.set('embedded','1');
      frame.className='rb-evidence-frame';frame.title=(row.scenario||row.title)+'的执行证据';frame.src=url.href;frame.loading='lazy';frame.referrerPolicy='no-referrer';slot.appendChild(frame);
    }else if(tab==='history'){
      const events=(snapshots.get(row.report.id)?.history||[]).filter(e=>e.case_id===row.case_id);
      slot.innerHTML='<section class="rb-meta-block"><h3>人工复核历史</h3><p class="rb-note">'+(snapshots.has(row.report.id)?'仅统计已保存的复核，改判不计为新执行。':'登录后可读取当前账号有权访问的复核历史。')+'</p>'+events.map(e=>`<article class="rb-history-item"><time>${api.esc(api.time(e.at))} · r${api.esc(e.revision)}</time><strong>${api.esc(e.actor_name)}</strong><p>${api.esc(e.after?.business_reason||'恢复原始判定')}</p></article>`).join('')+'</section><section class="rb-description"><h3>报告收录记录</h3><p>以下是该用例在所选日期报告中的收录记录，同一次执行可以被多份报告收录，不作为重试次数。</p></section>';
      for(const report of catalogReports.filter(r=>r.cases.some(c=>c.case_id===row.case_id))){const item=report.cases.find(c=>c.case_id===row.case_id);slot.insertAdjacentHTML('beforeend',`<article class="rb-history-item"><time>报告 ${api.esc(report.date)} · 执行 ${api.esc(api.time(item.executed_at))}</time><a href="${api.esc(sourceURL(report,false,row.case_id))}">查看该日期的报告</a></article>`);}
    }else if(tab==='environments')slot.innerHTML=`<section class="rb-meta-block"><h3>执行环境</h3>${api.fields([['环境',env.toUpperCase()],['报告日期',row.report.date],['原始执行时间',api.time(row.executed_at)],['追问人',row.asker||'未记录']])}</section><p class="rb-note">以上信息来自本次实际执行的归档。</p>`;
    else if(tab==='retries')slot.innerHTML=`<p class="rb-note">报告收录次数及人工复评不计为重试。已保存的执行尝试、重试与对比证据可在<a href="${esc(sourceURL(row.report,false,row.case_id))}">本次来源报告</a>的完整证据中查看。</p>`;
    else slot.innerHTML=`<p class="rb-note">原问答中的附件绑定与文件内容证据保留在<a href="${esc(sourceURL(row.report,false,row.case_id))}">本次来源报告</a>。没有独立归档的截图或附件下载清单时不补造附件。</p>`;
  }
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.data?.type!=='agent-report:height'||!Number.isFinite(event.data.height))return;
    const frame=document.querySelector('#portal-result-browser .rb-evidence-frame');if(!frame||event.source!==frame.contentWindow)return;
    frame.style.height=Math.min(150000,Math.max(350,event.data.height+16))+'px';frame.parentElement.querySelector('.rb-evidence-loading')?.remove();
  });
  function renderReports(){
    $('report-list').innerHTML=catalogReports.filter(r=>r.modules[section]).map(report=>{
      const current=currentRows([report]).filter(r=>r.section===section),c=counts(current);
      return `<article class="dated-report" data-report-id="${esc(report.id)}"><time class="report-date">${esc(time.format(report.generated_at))}</time><div><h3>${esc(catalog.sections.find(s=>s.id===section)?.name)} · ${env.toUpperCase()} 用例报告</h3><p>${c.total} 条 · 通过 ${c.pass} · 失败 ${c.fail} · 待复核 ${c.pending} · 未执行/延期 ${c.unexecuted}</p></div><div class="report-actions"><a href="${esc(sourceURL(report))}">查看用例 ↗</a><a href="${esc(sourceURL(report,true))}">进入复核 ↗</a></div></article>`;
    }).join('')||'<div class="empty-state"><h2>该模块在所选日期暂无报告</h2><p>其他模块和其他日期仍可查询。</p></div>';
  }
  const allowedStatuses=new Set(['pass','fail','skip','pending_qa','pending_fix','deferred']);
  function host(){return reviewHost||(reviewHost=new window.AgentReviewControls.DialogHost({onSaved:()=>{syncError='';sync();},onAuth:()=>{if(!auth?.authenticated)snapshots.clear();sync();}}));}
  function openReview(report,caseId='',status='',mode='login'){
    host().open({url:report.assets_url||report.url+'cloud-review/current/',reportId:report.id,digest:report.identity.source_digest,caseId,status,mode});
  }
  $('review-login').onclick=()=>{const report=allRows.find(r=>r.case_id===caseBrowser?.selected)?.report||catalogReports[0]||catalog?.reports[0];if(report)openReview(report);};
  document.addEventListener('change',event=>{
    const select=event.target.closest('#portal-result-browser [data-inline-review-status]');if(!select)return;
    const row=allRows.find(r=>r.case_id===select.dataset.inlineReviewStatus);if(!row)return;
    const selected=select.value;select.value=row.status;
    openReview(row.report,row.case_id,selected,'edit');
  });
  const validOverride=o=>o===null||(o&&allowedStatuses.has(o.business_status)&&typeof o.business_reason==='string'&&Array.isArray(o.failure_categories)&&o.failure_categories.every(x=>typeof x==='string'));
  function validateSnapshot(value,report){
    if(value?.schema!=='ai_assistant.cloud_review.v1'||Object.keys(report.identity).some(k=>value.identity?.[k]!==report.identity[k])||value.current_actor?.id!==auth.userId||!['viewer','reviewer'].includes(value.current_actor?.role)||!Number.isSafeInteger(value.revision)||value.revision<0)throw Error('复核身份或版本校验失败');
    // Validate the complete original review set, including archived scope removals.
    const expected=new Set(report.review_case_ids||report.cases.map(r=>r.case_id));
    if(!Array.isArray(value.cases)||value.cases.length!==expected.size||new Set(value.cases.map(c=>c.case_id)).size!==expected.size||value.cases.some(c=>!expected.has(c.case_id)||!Number.isSafeInteger(c.version)||c.version<0||!validOverride(c.override)))throw Error('复核用例集合校验失败');
    if(!Array.isArray(value.history)||value.history.length!==value.revision)throw Error('复核历史不完整');
    const latest=new Map();
    for(const [i,event]of value.history.entries()){
      const before=latest.get(event.case_id)||{override:null,version:0};
      if(event.revision!==i+1||!expected.has(event.case_id)||typeof event.actor!=='string'||typeof event.actor_name!=='string'||!validOverride(event.before)||!validOverride(event.after)||JSON.stringify(event.before)!==JSON.stringify(before.override))throw Error('复核审计链校验失败');
      latest.set(event.case_id,{override:event.after,version:before.version+1});
    }
    const canonical=v=>v===null?'null':JSON.stringify({business_status:v.business_status,business_reason:v.business_reason,failure_categories:v.failure_categories});
    for(const c of value.cases){const last=latest.get(c.case_id)||{override:null,version:0};if(c.version!==last.version||canonical(c.override)!==canonical(last.override))throw Error('复核终态与审计不一致');}
    const prior=snapshots.get(report.id);if(prior&&prior.revision>value.revision)throw Error('拒绝回退到旧复核版本');
    return value;
  }
  async function sync(){
    if(syncing||!auth||document.hidden)return;syncing=true;
    try{
      if(!auth.authenticated&&!await auth.restore())return;
      const reports=[...new Map([...selectedReports(),...(catalog.review_source_reports||[])].map(r=>[r.id,r])).values()];syncError='';
      for(let i=0;i<reports.length;i+=4){await Promise.all(reports.slice(i,i+4).map(async report=>{
        try{const value=await auth.request('/rest/v1/rpc/ai_review_snapshot',{p_report_id:report.id,p_source_digest:report.identity.source_digest});snapshots.set(report.id,validateSnapshot(value,report));}
        catch(error){syncError=error.status===403?'部分来源报告未授权；保留该来源最后确认的数据':error.message;}
      }));}
      render();
    }catch(error){syncError=error.message;render();}finally{syncing=false;}
  }
  function updateTimeChoices(){
    const current=$('time-report-choice').value;
    try{const selected=time.range($('start-date').value,$('end-date').value),choices=time.filtered(catalog?.reports||[],selected.from,selected.to,section);$('time-report-choice').innerHTML=time.options(choices,choices.some(r=>r.id===current)?current:choices.length===1?choices[0].id:'');return {choices,selected};}
    catch(error){$('date-error').textContent=error.message;return null;}
  }
  function openTimeReport(report,selected){location.assign(time.url(report,{section,caseId:selectedCase,from:selected.from,to:selected.to}));}
  function applyDates(from,to,navigate=false){
    let selected;try{selected=time.range(from,to);}catch(error){$('date-error').textContent=error.message;return;}
    start=selected.from;end=selected.to;page=1;$('date-error').textContent='';render();
    const choices=time.filtered(catalog.reports,start,end,section);
    if(navigate&&choices.length===1){openTimeReport(choices[0],selected);return;}
    datePopover.close();sync();
  }
  const datePopover=time.popover($('date-toggle'),$('date-panel'),{isOpen:()=>!$('date-panel').hidden,setOpen:value=>{$('date-panel').hidden=!value;}});
  $('date-toggle').onclick=()=>{$('date-panel').hidden=!$('date-panel').hidden;datePopover.refresh();};
  $('apply-date').onclick=()=>applyDates($('start-date').value,$('end-date').value,true);
  for(const id of ['start-date','end-date'])$(id).onchange=()=>{$('date-error').textContent='';updateTimeChoices();};
  $('open-time-report').onclick=()=>{const result=updateTimeChoices();if(!result)return;const report=result.choices.find(r=>r.id===$('time-report-choice').value);if(report)openTimeReport(report,result.selected);else $('date-error').textContent=result.choices.length?'请选择该时间段的一份报告。':'该时间段暂无对应报告。';};
  for(const b of document.querySelectorAll('[data-days]'))b.onclick=()=>{const selected=time.presets(b.dataset.days);applyDates(selected.from,selected.to);};
  $('show-all-history').onclick=()=>applyDates('','');
  $('stat-toggle').onclick=()=>{const open=$('stat-explanation').hidden;$('stat-explanation').hidden=!open;$('stat-toggle').setAttribute('aria-expanded',String(open));};
  $('module-grid').onclick=e=>{const b=e.target.closest('[data-section]');if(!b)return;section=b.dataset.section;selectedCase='';caseIds.clear();caseIdFilter?.reset();page=1;render();window.scrollTo({top:0,behavior:'instant'});};
  $('all-modules').onclick=()=>{section='';selectedCase='';caseIds.clear();caseIdFilter?.reset();page=1;render();};
  function setTab(value){tab=value;document.body.classList.toggle('portal-split',!!section&&value==='cases'&&catalogReports.length>0);$('cases-pane').hidden=value!=='cases';$('reports-pane').hidden=value!=='reports';$('tab-cases').setAttribute('aria-selected',String(value==='cases'));$('tab-reports').setAttribute('aria-selected',String(value==='reports'));}
  $('tab-cases').onclick=()=>setTab('cases');$('tab-reports').onclick=()=>setTab('reports');
  for(const id of ['case-search','case-status','case-priority','case-submodule'])$(id).addEventListener(id==='case-search'?'input':'change',()=>{page=1;renderCases();});
  $('reset-case-filters').onclick=()=>{for(const id of ['case-search','case-status','case-priority','case-submodule'])$(id).value='';if(caseBrowser)caseBrowser.status='';caseIds.clear();caseIdFilter?.reset();updateURL();page=1;renderCases();};
  $('previous-page').onclick=()=>{page--;renderCases();};$('next-page').onclick=()=>{page++;renderCases();};
  async function main(){
    try{
      const fetchLocal=async name=>{const r=await fetch(name,{cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('无法读取报告索引，请稍后重试。');return r.json();};
      [catalog,config,uiDefinitions]=await Promise.all([fetchLocal('data/'+env+'/catalog.json'),fetchLocal('data/'+env+'/config.json'),fetchLocal('data/ui-cases.json')]);
      if(uiDefinitions.schema!=='agent_ui.case_definitions.v1'||!Array.isArray(uiDefinitions.cases))throw Error('UI用例定义校验失败。');
      uiDefinitions={...uiDefinitions,cases:window.AgentCaseScope?.rows(uiDefinitions.cases)||uiDefinitions.cases};
      if(catalog.environment!==env||catalog.schema!=='agent_report.portal.v1'||catalog.reports.some(r=>r.environment!==env||r.cases.some(c=>!catalog.sections.some(s=>s.id===c.section))||!time.validURL(r)))throw Error('环境或报告索引校验失败。');
      $('catalog-time').textContent='索引更新 '+new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(catalog.generated_at));
      render();
      if(window.AIReviewSession){auth=new window.AIReviewSession(config,{onInvalidated:()=>{syncError='登录已失效；已读取的数据保留为上次确认版本';render();}});await sync();}
    }catch(error){$('load-error').hidden=false;$('load-error').textContent=error.message;$('module-grid').hidden=true;$('range-caption').textContent='报告暂时不可用';}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});window.addEventListener('focus',sync);setInterval(sync,5000);
  main();
})();
