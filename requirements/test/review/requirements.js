const reportSiteBase=new URL('../../../',import.meta.url).pathname;
const productReport=reportSiteBase==='/Agent_Ealuation_product_reports/';
const asset=name=>{const url=new URL(name,import.meta.url);if(document.body.dataset.reportVersion==='previous'&&['./agent-index.json','./model-reports.json','./evaluation-evidence.json','./business-sections.json'].includes(name))url.pathname=`${reportSiteBase}requirements/${document.body.dataset.reportEnvironment}/previous/review/${name.slice(2)}`;url.search=new URL(import.meta.url).search;return url};
const env=document.body.dataset.reportEnvironment||'test',panel=document.body.dataset.requirementPanel||'';
const businessOverview=document.body.hasAttribute('data-business-overview');
const withModels=panel==='agent'||businessOverview;
const optionalData=name=>fetch(asset(name),{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
async function productData(){
 const file=document.querySelector('meta[name="product-startup"]')?.content;
 if(!productReport||!withModels||!file||document.body.dataset.reportVersion==='previous'||!window.DecompressionStream)return null;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetch(asset('./'+file),{signal:controller.signal});
  if(!response.ok)throw Error('startup');
  const payload=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
  const byId=new Map(payload.models.profiles.flatMap(p=>p.rows.map(r=>[r.case_id,r])));
  payload.index.rows=payload.index.rows.map(({case_id,delta,omit})=>{
   const row={...byId.get(case_id),...delta};
   for(const k of omit)delete row[k];
   if(row.case_id!==case_id)throw Error('case mismatch');
   return row;
  });
  return payload;
 }catch{return null;}finally{clearTimeout(timer);}
}
const startup=productData();
const [{validateSnapshot,automaticReason},
       {installProjection},
       {installStatusControls},
       {projectNativeHome,projectNativePanel},
       {BusinessFilter},
       {installEvaluationGraphs},
       {failingMetric,summarize,attachMetricEvidence},
       {installModelSelector},
       {installBusinessOverview},
       {installReportHeading},
       data,modelCatalog,sections,metricEvidence]=await Promise.all([
 import(asset('./review-core.mjs')),
 import(asset('./review-projection.mjs')),
 import(asset('./status-controls.mjs')),
 import(asset('./native-home.mjs')),
 import(asset('./business-filter.mjs')),
 import(asset('./evaluation-graphs.mjs')),
 import(asset('./evaluation-metrics.mjs')),
 import(asset('./model-selector.mjs')),
 import(asset('./business-overview.mjs')),
 import(asset('./report-heading.mjs')),
 Promise.all((panel?[panel]:['agent','mac','ios']).map(async name=>{
  const bundled=await startup;
  if(bundled)return name==='agent'?bundled.index:bundled[name];
  for(const file of name==='agent'?['agent-index','agent']:[name]){
   try{const r=await fetch(asset('./'+file+'.json'),{cache:'no-cache'});if(r.ok)return await r.json();}catch{}
  }
  throw Error('报告数据暂时不可用');
 })),
 withModels?startup.then(v=>v?.models??optionalData('./model-reports.json')):null,
 withModels?startup.then(v=>v?.sections??optionalData('./business-sections.json')):null,
 panel==='agent'&&!productReport?optionalData('./evaluation-evidence.json'):null,
]);
const base=data[0],allRows=data.flatMap(d=>d.rows),sources=[...new Map(data.flatMap(d=>d.sources).map(r=>[r.id,r])).values()];
// A report may explicitly limit its current view to one executed batch. The
// native Allure tree still contains its archived leaves, so keep an active
// projection even when the user has not selected an additional filter.
const executionScoped=panel==='agent'&&base.execution_scope?.mode==='executed_batch';
const executionScopeNote=executionScoped?document.createElement('p'):null;
if(executionScopeNote){executionScopeNote.className='report-execution-scope';executionScopeNote.textContent=base.execution_scope.description||'本报告仅展示本轮实际执行或已发起的用例；未完成和待复核保留真实状态。';}
const reportHeading=installReportHeading({metadata:base,panel});
if((businessOverview||new URL(location.href).searchParams.has('section'))&&(!modelCatalog||sections?.contract!=='agent_requirement.business_sections.v1'||sections.environment!==env))throw Error('业务模块报告暂时不可用');
if(modelCatalog?.contract==='agent_evaluation.model_reports.v1')for(const source of modelCatalog.sources){
 const existing=sources.find(s=>s.id===source.id);if(existing)existing.case_models=source.case_models;else sources.push(source);
}
// Optional same-request resources; never attach a later run's usage to old results.
if(metricEvidence?.contract==='agent_evaluation.metric_evidence.v2')for(const row of allRows){
 const metrics=attachMetricEvidence(row,metricEvidence,env);
 if(metrics)row.evaluation_metrics=metrics;
}
if(metricEvidence?.contract==='agent_evaluation.metric_evidence.v2')for(const profile of modelCatalog?.profiles||[]){
 for(const row of profile.rows){const metrics=attachMetricEvidence(row,metricEvidence,env);if(metrics)row.evaluation_metrics=metrics;}
}
const sourceMap=new Map(sources.map(s=>[s.id,s])),snapshots=new Map();let stale='',syncing=false,ready=false;
if(productReport){
 for(const source of sources){
  sourceMap.set(source.identity.report_id,source);
  source.case_models??={};
 }
 for(const profile of modelCatalog?.profiles||[])for(const row of profile.rows){
  const source=sourceMap.get(row.source?.id);
  if(source)source.case_models[row.case_id]=profile.id;
 }
 for(const row of [...allRows,...(modelCatalog?.profiles?.flatMap(p=>p.rows)||[])])row.panel??='agent';
}
let reviewEpoch=0;const effectiveCache=new WeakMap(),manualCache=new Map();
const tools=document.createElement('nav');tools.className='requirement-tools';tools.setAttribute('aria-label','需求报告导航');
tools.innerHTML=(productReport?'<span class="requirement-environment">TEST</span>':(panel==='agent'||!panel)?'<label class="requirement-environment"><select aria-label="选择测试环境"><option value="test">TEST</option><option value="pre">PRE</option></select></label>':'<a href="'+reportSiteBase+'requirements/test/"'+(env==='test'?' aria-current="page"':'')+'>TEST</a>')+'<small role="status">原始执行快照</small><button type="button">登录复核</button>';
const stateLabel=tools.querySelector('small'),login=tools.querySelector('button');
const environmentSelect=tools.querySelector('.requirement-environment select');
if(environmentSelect){
 environmentSelect.value=env;
 environmentSelect.onchange=async()=>{
  const target=environmentSelect.value;if(!['test','pre'].includes(target)||target===env)return;
  environmentSelect.disabled=true;
  document.documentElement.dataset.agentLeaving='true';
  document.documentElement.dataset.agentStartup='pending';
  try{
   const response=await fetch(reportSiteBase+'requirements/'+target+'/review/model-reports.json',{cache:'no-store'});
   if(!response.ok)throw Error('目标环境报告暂时不可用');
   const catalog=await response.json();if(catalog.contract!=='agent_evaluation.model_reports.v1'||catalog.environment!==target)throw Error('目标环境报告信息不完整');
   const url=new URL(reportSiteBase+'requirements/'+target+'/'+(!panel?'overview.html':'agent/'),location.origin),current=new URL(location.href);
   if(panel==='agent'&&current.searchParams.get('view')==='cases')url.searchParams.set('view','cases');
   if(panel==='agent'&&current.searchParams.has('section'))url.searchParams.set('section',current.searchParams.get('section'));
   const models=new Set(modelReports?.profiles.map(p=>p.model)||[]),matches=catalog.profiles.filter(p=>models.has(p.model));
   if(matches.length)url.searchParams.set('models',matches.map(p=>p.id).join(','));
   if(panel==='agent')url.hash='charts';location.assign(url);
  }catch(error){delete document.documentElement.dataset.agentLeaving;document.documentElement.dataset.agentStartup='ready';environmentSelect.value=env;environmentSelect.disabled=false;stale=error.message;update();}
 };
}
const auth=new window.AIReviewSession(base.config,{onInvalidated(){stale='登录已结束；保留最后确认的人工复核';update();}});
const host=new window.AgentReviewControls.DialogHost({onSaved:()=>sync(),onAuth:()=>sync()});
const readabilityReviews=new Map();
async function syncReadability(source,change={}){
 const {report_id,source_digest}=source.identity;
 const records=await auth.request('/rest/v1/rpc/product_readability',{p_report_id:report_id,p_source_digest:source_digest,...change});
 for(const record of records){
  const prior=readabilityReviews.get(record.execution_key);
  if(!prior||record.version>prior.version){
   readabilityReviews.set(record.execution_key,record);
   reviewEpoch++;
  }
 }
}
function scoreProjection(row){
 const metrics=row.evaluation_metrics,task=metrics?.task_assessment;
 const review=readabilityReviews.get(metrics?.execution_key);
 if(!task||!review||review.case_id!==row.case_id)return {};
 const original=task.readability;
 const audit={actor:review.actor,at:review.saved_at,saved:true,evidence_refs:['product_readability/'+review.execution_key+'/'+review.version]};
 const readability=review.score==null?original:{score:review.score,state:'observed',manual_review:audit,evidence_refs:audit.evidence_refs};
 return {scoreReview:review,automaticScore:original?.score,evaluation_metrics:{...metrics,task_assessment:{...task,readability}}};
}
function readabilityEditor(row,tab,slot){
 const metrics=row.evaluation_metrics;
 if(!productReport||tab!=='overview'||!metrics?.execution_key||metrics.task_assessment?.checks?.completed?.value!==true)return;
 const version=row.scoreReview?.version||0;
 let box=slot.querySelector('[data-score-editor]');
 if(box?.dataset.scoreEditor===String(version)&&box.dataset.loggedIn===String(auth.authenticated))return;
 if(!box){box=document.createElement('section');box.className='rb-meta-block';slot.querySelector('.rb-meta-block')?.after(box);}
 box.dataset.scoreEditor=String(version);
 box.dataset.loggedIn=String(auth.authenticated);
 const manual=row.scoreReview?.score;
 const original=row.scoreReview?row.automaticScore:metrics.task_assessment.readability?.score;
 box.innerHTML='<h3>可读性</h3><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span></span><select aria-label="可读性评分"></select><button type="button">保存评分</button><button type="button">恢复自动分</button><small role="status"></small></div>';
 box.querySelector('span').textContent='自动 '+(original==null?'未评分':original+'/5')+(manual==null?'':' · 人工 '+manual+'/5');
 const select=box.querySelector('select'),[save,reset]=box.querySelectorAll('button'),note=box.querySelector('small');
 select.add(new Option('请选择',''));
 for(let n=1;n<=5;n++)select.add(new Option(n+' 分',String(n)));
 select.value=String(manual??original??'');
 reset.hidden=manual==null;
 if(!auth.authenticated)save.textContent='登录评分';
 async function submit(score){
  if(!auth.authenticated){openReview(null);return;}
  if(score!==null&&(!score||score===manual)){note.textContent=score?'已保存此分数':'请选择评分';return;}
  save.disabled=reset.disabled=true;
  try{
   await syncReadability(row.source,{p_case_id:row.case_id,p_execution_key:metrics.execution_key,p_version:version,p_score:score});
   update();
  }catch(e){note.textContent='未确认保存，请同步后重试';await sync();}
  finally{save.disabled=reset.disabled=false;}
 }
 save.onclick=()=>submit(Number(select.value));
 reset.onclick=()=>submit(null);
}
function latestManual(model=''){
 if(manualCache.has(model))return manualCache.get(model);
 const latest=new Map();
 for(const row of [...allRows,...(modelCatalog?.profiles?.flatMap(p=>p.rows)||[])]){
  const saved=row.saved_manual_review;if(!saved?.case?.version)continue;
  const source=sourceMap.get(saved.identity?.report_id);if(!source)continue;
  if(model&&model!=='model-unobserved'&&source.case_models?.[row.case_id]!==model)continue;
  const key=row.panel+'|'+row.case_id,prior=latest.get(key);
  if(!prior||Date.parse(saved.case.updated_at)>Date.parse(prior.row.updated_at))latest.set(key,{row:saved.case,source,snapshot:{revision:saved.revision},savedAtBuild:true});
 }
 for(const [id,s]of snapshots)for(const row of s.cases){
  if(!row.version)continue;
  const source=sourceMap.get(id),actual=source.case_panels?.[row.case_id]||(/^AA-(UI|FMU)-/.test(row.case_id)?(/-IOS-/.test(row.case_id)?'ios':'mac'):'agent');
  if(model&&model!=='model-unobserved'&&source.case_models?.[row.case_id]!==model)continue;
  const key=actual+'|'+row.case_id,prior=latest.get(key);if(!prior||Date.parse(row.updated_at)>Date.parse(prior.row.updated_at))latest.set(key,{row,source,snapshot:s});
 }
 manualCache.set(model,latest);return latest;
}
function effectiveRows(rows,model=''){
 const cached=effectiveCache.get(rows);if(cached?.epoch===reviewEpoch&&cached.model===model)return cached.rows;
 const manual=latestManual(model);
 const result=rows.map(row=>{
  const candidate=manual.get(row.panel+'|'+row.case_id);
  const started=Date.parse(row.execution_started_at||row.executed_at);
  const newerRun=!row.carried_forward_execution&&row.kind!=='not_executed'&&
    ['pass','fail','pending','pending_qa','timeout'].includes(row.status)&&
    started>Date.parse(candidate?.row.updated_at);
  const saved=newerRun?undefined:candidate,override=saved?.row.override;
  const reset=saved?.row.version>0&&override===null;
  const raw=reset?(row.original_ai_review||row):row;
  return {...row,...scoreProjection(row),source:sourceMap.get(row.source?.id)||row.source,current_reset:reset,raw_status:row.status==='skip'&&row.executed_at&&!row.raw_status?'skip':row.raw_status,current_status:override?.business_status||raw.status,current_reason:override?.business_reason||(reset?raw.reason:automaticReason(row)),
          reviewed:!!override,saved:saved?.row,review_source:saved?.source,
          failure_categories:override?.failure_categories||row.failure_categories||[]};
 });
 effectiveCache.set(rows,{epoch:reviewEpoch,model,rows:result});return result;
}
function currentRows(){return effectiveRows(allRows);}
let projection=null,statusControls=null,caseFilter=null,caseFilterRoot=null,businessFilter=null,businessFilterRoot=null;
const metricScope=()=>{const p=new URL(location.href).searchParams;return p.get('metricFailures')==='1'?p.get('metric')||'overall':'';};
const matchesMetric=row=>!metricScope()||failingMetric(row,metricScope());
function matchesBusiness(row){return !businessFilter?.selected.size||businessFilter.selected.has(row.requirement);}
function scopeFilter(){const ids=caseFilter?.selected,names=businessFilter?.selected,m=metricScope();return executionScoped||ids?.size||names?.size||m?{key:JSON.stringify([executionScoped,[...(ids||[])].sort(),[...(names||[])].sort(),m]),predicate:row=>(!ids?.size||ids.has(row.case_id))&&matchesBusiness(row)&&matchesMetric(row)}:null;}
function scopedRows(rows=currentRows()){const scope=scopeFilter();return scope?rows.filter(scope.predicate):rows;}
function filterChanged(){statusControls?.update(scopedRows());updateCaseChoices();projection?.update(currentRows());mount();}
function updateCaseChoices(){caseFilter?.setRows(currentRows().filter(r=>(!statusControls?.selection||statusControls.selection.predicate(r))&&matchesBusiness(r)));}
function combinedFilter(){
 const status=statusControls?.selection,ids=caseFilter?.selected,names=businessFilter?.selected;
 return executionScoped||status||ids?.size||names?.size||metricScope()?{key:JSON.stringify([executionScoped,status?.key,[...(ids||[])].sort(),[...(names||[])].sort(),metricScope()]),predicate:row=>(!status||status.predicate(row))&&(!ids?.size||ids.has(row.case_id))&&matchesBusiness(row)&&matchesMetric(row)}:null;
}
const modelReports=panel==='agent'||businessOverview?installModelSelector({catalog:modelCatalog,env,BusinessFilter,sections,readabilityEditor,matchesFailure:failingMetric,openReview,getRows:id=>effectiveRows(modelCatalog.profiles.find(p=>p.id===id)?.rows||[],id)}):null;
const graphs=panel==='agent'?installEvaluationGraphs({getRows:()=>currentRows().filter(matchesBusiness).filter(r=>!caseFilter?.selected.size||caseFilter.selected.has(r.case_id)),env,modelReports,productReport}):null;
const businessView=businessOverview?installBusinessOverview({environment:env,sections,modelReports,currentRows,summarize,api:window.AgentTestBrowser}):null;
if(panel){
 businessFilterRoot=document.createElement('details');businessFilterRoot.id='requirement-business-filter';
 businessFilter=new BusinessFilter(businessFilterRoot,allRows,names=>{const url=new URL(location.href);if(names.length)url.searchParams.set('requirements',names.join(','));else url.searchParams.delete('requirements');history.replaceState(history.state,'',url);filterChanged();});
 businessFilter.setSelected((new URL(location.href).searchParams.get('requirements')||'').split(',').filter(Boolean));
 caseFilterRoot=document.createElement('details');caseFilterRoot.id='requirement-case-filter';
 caseFilter=new window.AgentTestBrowser.CaseIdFilter(caseFilterRoot,ids=>{const url=new URL(location.href);if(ids.length)url.searchParams.set('cases',ids.join(','));else url.searchParams.delete('cases');history.replaceState(history.state,'',url);filterChanged();});
 caseFilter.setSelected((new URL(location.href).searchParams.get('cases')||'').split(',').filter(Boolean));caseFilter.setRows(currentRows());
 statusControls=installStatusControls(scopedRows,filterChanged);
 updateCaseChoices();
 projection=installProjection({panel,rows:base.rows},currentRows,e=>{stale=e.message;update();},()=>!host.dialog.open,combinedFilter,scopeFilter);
 window.addEventListener('popstate',()=>{caseFilter.setSelected((new URL(location.href).searchParams.get('cases')||'').split(',').filter(Boolean));businessFilter.setSelected((new URL(location.href).searchParams.get('requirements')||'').split(',').filter(Boolean));filterChanged();});
}
function currentCase(){const id=location.hash.slice(1).split('/')[0];return currentRows().find(r=>r.result_id===id);}
function openReview(row,status=''){
 const source=row?.review_source?.assets_url?row.review_source:row?.source||sources.find(s=>s.assets_url);
 if(!source?.assets_url){stateLabel.textContent='尚未执行，没有可复核的原始执行';return;}
 host.open({url:source.assets_url,reportId:source.identity.report_id,digest:source.identity.source_digest,caseId:row?.case_id||'',status,mode:row?'edit':'login',loginFirst:!!row&&!auth.authenticated});
}
login.onclick=()=>openReview(null);
const inline=document.createElement('span');inline.className='requirement-current-select';
inline.addEventListener('change',event=>{const row=currentCase();if(!row)return;const value=event.target.value;event.target.value=row.current_status;openReview(row,value);});
function mount(){
 const nativeTools=document.querySelector('[data-testid="toggle-layout-button"]')?.parentElement;
 const header=nativeTools||document.querySelector('header');if(header&&tools.parentElement!==header){header.dataset.requirementTools='';header.append(tools);}
 const overviewLink=panel&&document.querySelector('[data-testid="overview-link"]');
 if(overviewLink){
  const url=new URL(`${reportSiteBase}requirements/${env}/overview.html`,location.origin),models=new URL(location.href).searchParams.get('models');
  if(models)url.searchParams.set('models',models);
  if(overviewLink.href!==url.href)overviewLink.href=url.href;
  if(!overviewLink.hasAttribute('data-requirement-overview')){overviewLink.dataset.requirementOverview='';overviewLink.addEventListener('click',event=>{if(panel==='agent'&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){document.documentElement.dataset.agentLeaving='true';document.documentElement.dataset.agentStartup='pending';}});}
 }
 statusControls?.mount();
 if(panel&&!(panel==='agent'&&modelReports&&location.hash==='#charts'))projectNativePanel(document,scopedRows(),window.AgentTestBrowser);
 const severity=document.querySelector('[data-testid="severity-filter"]'),filterBar=severity?.parentElement?.parentElement;
 if(filterBar&&businessFilterRoot&&businessFilterRoot.parentElement!==filterBar){filterBar.dataset.requirementFilterBar='';filterBar.append(businessFilterRoot);}
 if(businessFilterRoot?.open)businessFilter.fit();
 const shortcut=document.querySelector('.report-status-filters');if(shortcut&&caseFilterRoot&&caseFilterRoot.previousElementSibling!==shortcut)shortcut.after(caseFilterRoot);
 const row=currentCase(),title=document.querySelector('[data-testid="test-result-info-title"]');
 if(row&&title?.textContent.startsWith(row.case_id+'｜')){
  const native=title.parentElement.querySelector('[data-testid^="test-result-status-"]');
  if(native){native.dataset.requirementOriginalStatus='';if(inline.nextElementSibling!==native)native.before(inline);
   const text=window.AgentReviewControls.select({...row,status:row.current_status},{disabled:!row.source,title:row.source?'修改结果并提交原报告复核':'尚未执行，不能修改成业务通过'});
   if(inline.dataset.markup!==text){inline.innerHTML=text;inline.dataset.markup=text;}
  }
 }else inline.remove();
 const description=document.querySelector('[data-testid="test-result-description"]');
 if(row&&description){
  let frame=description.querySelector('iframe.requirement-evidence-frame');
  if(frame?.dataset.caseId!==row.case_id){frame?.remove();frame=document.createElement('iframe');frame.className='requirement-evidence-frame';frame.dataset.caseId=row.case_id;frame.title=row.case_id+' 执行证据';const address=new URL(row.evidence_url,location.href);address.search=new URL(import.meta.url).search;if(row.evidence_digest)address.searchParams.set('evidence',row.evidence_digest);frame.src=address.href;description.append(frame);
   frame.onload=()=>{syncEvidence(frame);};
  }
  syncEvidence(frame);
 }
 if(businessView){modelReports?.mount(document.getElementById('business-model-anchor'));businessView.mount();}
 else if(!panel)updateHome();
 graphs?.mount();
 reportHeading.mount();
 const familyHeading=executionScopeNote&&document.querySelector('.report-family-heading');
 if(familyHeading&&executionScopeNote.previousElementSibling!==familyHeading)familyHeading.after(executionScopeNote);
 if(panel==='agent'){
  let banner=document.getElementById('agent-metric-filter-note');
  if(metricScope()&&location.hash!=='#charts'){
   if(!banner){banner=document.createElement('div');banner.id='agent-metric-filter-note';document.body.prepend(banner);}
   const text='当前只显示'+(metricScope()==='overall'?'全部评测':'对应指标')+'的失败用例（含待修复）';
   if(banner.dataset.scope!==metricScope()){banner.replaceChildren(document.createTextNode(text+'　'));const link=document.createElement('a');const u=new URL(location.href);u.searchParams.delete('metric');u.searchParams.delete('metricFailures');u.hash='';u.searchParams.set('view','cases');link.href=u.pathname+u.search;link.textContent='清除指标筛选';banner.append(link);banner.dataset.scope=metricScope();}
  }else banner?.remove();
 }
}
function syncEvidence(frame){
 try{const doc=frame.contentDocument,row=currentCase();if(!doc?.body||!row||doc.body.dataset.requirementCase!==row.case_id)return;
  if(row.current_batch_preparation&&!doc.querySelector('[data-current-batch-preparation]')){const note=doc.createElement('section');note.dataset.currentBatchPreparation='';note.style.cssText='padding:12px;border:1px solid #dccdec;background:#faf7fd;margin:12px 0';note.textContent='本轮复测说明：'+row.current_batch_preparation.reason+' 原执行时间、结果及人工复核保持不变。';doc.body.prepend(note);}
  const p=doc.querySelector('[data-current-business-reason]');if(p&&p.textContent!=='业务判定：'+row.current_reason)p.textContent='业务判定：'+row.current_reason;
  const height=Math.min(12000,Math.max(450,doc.documentElement.scrollHeight+16));if(frame.style.height!==height+'px')frame.style.height=height+'px';
 }catch{}
}
function updateHome(){
 const api=window.AgentTestBrowser,rows=currentRows();
 const cards=[...document.querySelectorAll('[data-testid="summary-report-card"]')];
 for(const card of cards){
  const name=['agent','mac','ios'].find(k=>new URL(card.href,location.href).pathname.includes('/'+k+'/'));if(!name)continue;
  card.dataset.requirementPanel=name;card.removeAttribute('target');
  if(name==='agent'){
   const url=new URL(card.href,location.href),models=new URL(location.href).searchParams.get('models');
   if(models)url.searchParams.set('models',models);else url.searchParams.delete('models');url.hash='charts';
   if(card.href!==url.href)card.href=url.href;
  }
  projectNativeHome(card,rows.filter(r=>r.panel===name),api);
 }
 if(!document.documentElement.dataset.agentLeaving&&cards.length===3&&cards.every(card=>card.querySelector('[data-native-home-count]'))&&['pending','failed'].includes(document.documentElement.dataset.agentStartup))document.documentElement.dataset.agentStartup='ready';
}
function update(){
 login.textContent=auth.authenticated?'复核账号':'登录复核';stateLabel.textContent=stale|| (window.requirementReportFreshnessError?'未能确认最新版本，显示已加载报告':snapshots.size?'已同步人工复核':allRows.some(r=>r.saved_manual_review)?'已保存的人工复核快照，登录后同步更新':'原始执行快照');
 const rows=currentRows();statusControls?.update(scopedRows(rows));updateCaseChoices();projection?.update(rows);mount();
}
async function sync(){
 if(syncing||document.hidden)return;syncing=true;
 try{
  if(!auth.authenticated&&!await auth.restore()){ready=true;update();return;}
  stale='';
  for(let i=0;i<sources.length;i+=4)await Promise.all(sources.slice(i,i+4).map(async source=>{
   try{const value=await auth.request('/rest/v1/rpc/ai_review_snapshot',{p_report_id:source.identity.report_id,p_source_digest:source.identity.source_digest});
    const checked=validateSnapshot(value,{identity:source.identity,rows:source.case_ids.map(case_id=>({case_id}))},auth.userId);
    if(snapshots.get(source.id)?.revision>checked.revision)throw Error('复核返回旧版本，已拒绝回退');if(!snapshots.has(source.id)||snapshots.get(source.id).revision!==checked.revision){snapshots.set(source.id,checked);reviewEpoch++;manualCache.clear();}
    if(productReport)await syncReadability(source);
   }catch(error){stale=error.status===403?'部分来源未授权，保留最后确认的结果':error.message;}
  }));ready=true;update();
 }catch(error){stale=error.message;update();}finally{syncing=false;}
}
let frame=0;const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;observer.disconnect();mount();observer.observe(document.body,{childList:true,subtree:true});});};
const observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});
window.addEventListener('hashchange',schedule);window.addEventListener('agent-model-selection',mount);window.addEventListener('focus',sync);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});setInterval(sync,5000);
window.addEventListener('pageshow',event=>{if(event.persisted&&document.documentElement.dataset.agentLeaving){delete document.documentElement.dataset.agentLeaving;document.documentElement.dataset.agentStartup='ready';mount();}});
window.AgentRequirementReport={currentRows,base,sources,sync,modelReports,sections,get ready(){return ready},get evaluationSummary(){return graphs?.summary}};
update();sync();
