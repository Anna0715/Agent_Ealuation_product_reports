const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const drillURL=new URL('./evaluation-metrics.mjs',import.meta.url);
drillURL.search=new URL(import.meta.url).search;
const {drilldown,readabilityScore,productRetrieval}=await import(drillURL);
function retrievalItems(data){
 const items=data.breakdown.items;
 if(!items?.length)return '';
 const start=data.actual?'all':'miss';
 const states={hit:'命中',extra:'额外',miss:'漏召回'};
 const filters=[['all','全部实际返回',data.actual],['hit',states.hit,data.correct],
  ['extra',states.extra,data.actual-data.correct],['miss',states.miss,data.expected-data.correct]];
 const tabs=filters.map(([key,label,n])=>'<button type="button" data-scope="'+key+'" aria-pressed="'+(key===start)+'"'+
  (!n?' disabled':'')+'>'+label+' '+n+'</button>').join('');
 const rows=items.map(({state,label,text},i)=>{
  const miss=state==='miss';
  const number=miss?'漏 '+(i-data.actual+1):i+1;
  return '<li data-result="'+esc(state)+'"'+(miss!==(start==='miss')?' hidden':'')+'><div><strong>'+number+'</strong> '+
    '<b class="pr-'+esc(state)+'">'+states[state]+'</b> '+esc(label)+'</div><div>'+esc(text)+'</div></li>';
 }).join('');
 return '<div class="pr-filters" role="group" aria-label="检索记录范围">'+tabs+'</div>'+
  '<small>时间为东京时间。漏召回单独编号，不计入实际返回。</small>'+
  '<ol class="pr-items" tabindex="0" aria-label="逐条检索记录">'+rows+'</ol>';
}
function bindRetrievalFilters(slot){
 const filters=slot.querySelector('.pr-filters');
 if(!filters)return;
 const list=slot.querySelector('.pr-items');
 filters.addEventListener('click',event=>{
  const button=event.target.closest('button[data-scope]');
  if(!button||button.disabled)return;
  const scope=button.dataset.scope;
  for(const tab of filters.children)tab.setAttribute('aria-pressed',String(tab===button));
  for(const item of list.children)item.hidden=scope==='all'?item.dataset.result==='miss':item.dataset.result!==scope;
  list.scrollTop=0;
 });
}
function retrievalProof(data,raw){
 const proof=data?.breakdown;
 if(!proof||data.state!=='observed'||(!data.actual&&!proof.items?.length))return '';
 const extra=data.actual-data.correct, missed=data.expected-data.correct;
 const lines=proof.steps.map(s=>'<tr><td>'+esc(toolLabels.get(s.tool)||s.kind)+
  '<small>'+esc(s.kind)+(s.which?' · '+esc(s.which):'')+'</small></td><td>'+s.count+'</td><td>'+s.added+'</td><td>'+s.correct+'</td></tr>').join('');
 const messages=!proof.items&&proof.messages?.length?'<ol>'+proof.messages.map(m=>'<li><b class="'+(m.hit?'pr-hit':'')+'">'+
  (m.hit?'命中':'上下文')+'</b> '+esc(m.author)+' · '+esc(m.time)+'<div>'+esc(m.text)+'</div></li>').join('')+'</ol>':'';
 const range=proof.range_count?'<p>其中 '+proof.range_count+' 条来自其他会话，已去重。'+(proof.items?'已逐条列出。':'该部分只保留范围数量。')+'</p>':'';
 const order=raw?.comment_order||[];
 const linked=new Set(raw?.links?.flatMap(item=>item.refs)||[]);
 const comments=order.length&&order.length===data.actual&&order.every(k=>raw.records[k])?
  '<div class="pr-comments"><p>共 '+order.length+' 条评论，评测要点引用 '+linked.size+' 条，其他讨论 '+(order.length-linked.size)+' 条。时间为东京时间。</p>'+
  '<ol>'+order.map(k=>'<li><div><strong>'+esc(raw.records[k].label)+'</strong><span class="'+(linked.has(k)?'pr-hit':'')+'">'+
    (linked.has(k)?'要点引用':'其他讨论')+'</span></div><div>'+esc(raw.records[k].text)+'</div></li>').join('')+'</ol></div>':'';
 return '<details class="pr-proof"'+(comments?' open':'')+'><summary>检索明细 · 实际返回 '+data.actual+(comments?' 条评论原文':' 条')+' · 命中 '+data.correct+' 条 · 额外 '+extra+' 条'+
  (missed?' · 漏召回 '+missed+' 条':'')+'</summary><p>按本次检索的业务记录去重。重复读取只计一次，期望结果列出的是判定依据。</p>'+
  '<table><thead><tr><th>检索步骤</th><th>返回</th><th>新增</th><th>新增命中</th></tr></thead><tbody>'+lines+
  '</tbody><tfoot><tr><td>去重合计</td><td></td><td>'+data.actual+'</td><td>'+data.correct+'</td></tr></tfoot></table>'+range+messages+(comments||retrievalItems(data))+'</details>';
}
function retrievalDetail(row){
 if(!row.product_retrieval&&!row.evaluation_metrics?.product_retrieval)return '';
 const data=productRetrieval(row)??(row.kind==='unsupported'?row.product_retrieval:null);
 const raw=row.suite==='product_evaluation'&&row.product_expectation?.execution===row.evaluation_metrics?.execution_key?
  row.product_expectation?.originals:null;
 const unneeded=data?.state==='not_applicable'||data?.expected===0;
 const absent=row.kind==='unsupported'?'未执行':unneeded?'无需召回':'未采集';
 const ratio=n=>unneeded||data?.state!=='observed'?absent:n===0?'未召回':data.correct+'/'+n;
 const fields=[['应召回量',data?.expected],['实际召回量',data?.actual],['召回正确量',data?.correct],
  ['精准率',ratio(data?.actual)],['召回率',ratio(data?.expected)]];
 return '<section class="rb-meta-block pr-retrieval"><h3>业务数据召回</h3><dl>'+
  fields.map(([name,v])=>'<div><dt>'+name+'</dt><dd>'+esc(String(v??absent))+'</dd></div>').join('')+
  '</dl><p>'+esc(data?.reason||'本次执行缺少可核对的检索记录。')+'</p>'+retrievalProof(data,raw)+'</section>';
}
const toolLabels=new Map(Object.entries({
 ask_context:'查询上下文',search_context:'搜索上下文',conversation_message_vector_search:'按语义搜索聊天消息',
 activate_skills:'启用技能',conversation_message_search:'搜索聊天消息',material_ask:'查询资料',scratchpad_read:'读取工作记录',
 conversation_message_lookup:'读取消息详情',structured_schema:'查看数据结构',structured_select:'查询结构化数据',
 file_content:'读取文件内容',task_ask:'查询任务',group_scope:'查询群范围',report_digest:'获取汇报摘要',report_list:'查询汇报列表',
 memory_search:'搜索记忆',entity_get_source:'获取对象来源',memory_settle:'整理记忆',person_search:'查找人员',
 task_create:'创建任务',image_analyze:'分析图片',entity_resolve:'识别对象',request_user_input:'请求用户确认或选择',
 project_create:'创建项目',custom_field_create:'创建自定义字段',task_space_edit:'编辑任务空间',
 calendar_list:'查询日历列表',calendar_availability:'查询空闲时间',calendar_detail:'查看日历详情',
 task_comment_create:'添加任务评论',automation_create:'创建自动化',calendar_create:'创建日程',
 automation_list:'查询自动化列表',automation_pause:'暂停自动化'
}));
function showToolFlow(doc,card,row){
 for(const label of card.querySelectorAll('.business-comparison b')){
  if(/^缺失或差异[：:]/.test(label.textContent.trim()))label.style.color='#bf2433';
 }
 const table=card.querySelector('.tool-timing-table');
 const calls=row.trace_tools;
 if(!table||!calls?.length)return;
 const lines=[...table.querySelectorAll('tbody tr')];
 if(lines.length!==calls.length||lines.some(({cells},i)=>cells[0]?.textContent.trim()!==String(calls[i].step)||cells[1]?.textContent.trim()!==String(calls[i].seq)))return;
 const flow=doc.createElement('div');
 flow.className='tool-flow';
 const heading=doc.createElement('strong');
 heading.textContent='工具调用流程 · '+calls.length+' 次';
 flow.append(heading);
 let group,lastStep,lastRun;
 calls.forEach(({step,name,run_id},i)=>{
  if(!group||lastStep!==step||lastRun!==run_id){
   group=doc.createElement('p');
   group.textContent='步骤 '+step+'　';
   flow.append(group);
   lastStep=step;lastRun=run_id;
  }else group.append(' → ');
  const label=toolLabels.get(name)||name||'名称未采集';
  group.append(label);
  const cell=lines[i].cells[2];
  cell.dataset.businessTool='1';
  cell.replaceChildren(label);
  if(name&&name!==label){
   const code=doc.createElement('code');
   code.textContent=name;
   cell.append(code);
  }
 });
 const note=doc.createElement('small');
 note.textContent='按调用发起顺序排列，部分调用可能并行。';
 flow.append(note);
 table.before(flow);
}
// The product report carries a small, execution-bound projection of its sources.
// Read the existing item judgments without updating metrics or manual verdicts.
function showProductExpectation(doc,card,row){
 const view=row.product_expectation,metrics=row.evaluation_metrics;
 if(!view||row.suite!=='product_evaluation'||view.execution!==metrics?.execution_key||
    metrics.binding?.case_id!==row.case_id||metrics.binding.environment!==row.environment)return;
 const comparison=card.querySelector('.business-comparison');
 const original=comparison?.querySelector(':scope > [data-product-expectations]')||
  [...(comparison?.children||[])].find(n=>n.querySelector(':scope>b')?.textContent.trim()==='期望结果：');
 if(card.querySelector('.product-expected'))return;
 const recall=metrics.dimensions.recall;
 const items=recall.items||view.points||[];
 const missing=items.filter(x=>x.matches===false);
 const covered=items.filter(x=>x.matches===true);
 const node=(tag,text,cls)=>{
  const el=doc.createElement(tag);
  if(cls)el.className=cls;
  if(text)el.textContent=text;
  return el;
 };
 const section=node('section',null,'product-expected');
 section.setAttribute('aria-label','本次期望结果');
 const head=node('div',null,'pe-heading');
 head.append(node('strong','期望结果'));
 if(items.length){
  head.append(node('span','已覆盖 '+covered.length+' / '+items.length));
  if(missing.length)head.append(node('span','未覆盖 '+missing.length+' 项','pe-missing'));
 }
 section.append(head);
 const criterion=node('div',null,'pe-criterion');
 criterion.append(node('b','判断标准'),node('span',view.criterion));
 section.append(criterion);
 const list=(parent,group,kind)=>{
  const ol=node('ul',null,'pe-list');
  for(const item of group){
   const li=node('li');
   li.append(node('span',kind==='miss'?'未覆盖':'已覆盖',kind==='miss'?'pe-missing':'pe-covered'),node('span',item.text));
   ol.append(li);
  }
  parent.append(ol);
 };
 const fold=(parent,label)=>{
  const details=node('details');
  details.append(node('summary',label));
  parent.append(details);
  return details;
 };
 const sources=view.sources;
 const raw=view.originals;
 if(raw?.comment_order?.length){
  const count=new Set(raw.links.flatMap(link=>link.refs)).size;
  section.append(node('div',items.length+' 个评测要点共引用 '+count+' 条不同评论。全部 '+raw.comment_order.length+' 条原文见上方检索明细。','pe-note'));
 }
 if(raw&&raw.links?.length===Math.max(1,items.length)){
  const data=items.length?items:[{text:view.criterion,matches:null}];
  const grouped=data.map((item,i)=>({item,index:i,...raw.links[i]}));
  grouped.sort((a,b)=>Number(a.item.matches)-Number(b.item.matches));
  const table=node('table',null,'pe-compare');
  const tr=table.createTHead().insertRow();
  for(const title of ['覆盖状态','原始业务数据','评测要点']){
   const th=node('th',title);
   th.scope='col';tr.append(th);
  }
  const tbody=table.createTBody();
  const record=(cell,key)=>{
   const v=raw.records[key],block=node('div',null,'pe-record');
   block.dataset.source=key;
   block.append(node('div',v.label,'pe-origin'));
   if(v.text)block.append(node('div',v.text,'pe-verbatim'));
   if(v.media&&/^[0-9a-f]{24}\.png$/.test(v.media)){
    const link=node('a'),img=node('img');
    link.href=new URL('./product-originals/'+v.media,import.meta.url).href;
    link.target='_blank';link.rel='noopener noreferrer';
    img.alt=v.label;img.src=link.href;img.loading='lazy';
    link.append(img);block.append(link);
   }
   cell.append(block);
  };
  for(const {item,index,refs,shared} of grouped){
   const tr=tbody.insertRow();
   tr.dataset.point=index;
   const flag=tr.insertCell();
   flag.textContent=item.matches===null?'不适用':item.matches?'已覆盖':'未覆盖';
   flag.className=item.matches===null?'':item.matches?'pe-covered':'pe-missing';
   const cell=tr.insertCell();
   const hasMany=refs.length>3;
   if(shared)cell.append(node('div','共同依据 · '+refs.length+' 条','pe-origin'));
   if(hasMany){
    record(cell,refs[0]);
    const more=fold(cell,'其余 '+(refs.length-1)+' 条原始记录');
    for(const key of refs.slice(1))record(more,key);
   }else for(const key of refs)record(cell,key);
   const point=tr.insertCell();
   point.append(node('span',item.text,'pe-point'));
   if(raw.scope?.[index])point.append(node('div',raw.scope[index],'pe-note'));
  }
  section.append(table);
  if(!items.length)section.append(node('div','本例无需逐项列出业务数据。','pe-note'));
 }else if(items.length){
  section.append(node('b','应答要点与业务数据'));
  if(missing.length)list(section,missing,'miss');
  if(covered.length){
   const parent=covered.length>6?fold(section,'已覆盖的 '+covered.length+' 项'):section;
   list(parent,covered,'hit');
  }
 }else{
  section.append(node('div','本例无需逐项列出业务数据。','pe-note'));
 }
 for(const gap of row.review_explanation?.coverage_gaps||[])section.append(node('div',gap,'pe-note'));
 sources.forEach((s,i)=>{
  if(!raw&&s.document){
   section.append(node('b','《开发者平台建设方案》'));
   for(const line of s.document)section.append(node('div',line));
  }
  const round=sources.length>1?'第 '+(i+1)+' 轮 · ':'';
  if(!raw&&s.tasks?.length){
   const detail=fold(section,round+'相关任务记录 · '+s.tasks.length+' 条（东京时间）');
   for(const line of s.tasks)detail.append(node('div',line,'pe-task'));
  }
  section.append(node('div',round+'数据核对时间（东京） '+s.time+(s.updated?' · 变更后 '+s.updated:''),'pe-note'));
 });
 const style=node('style',`
  .product-expected{margin:10px 0 12px;padding:10px 0;border-block:1px solid #dce4ec;line-height:1.65;overflow-wrap:anywhere;color:#243348}
  .pe-heading{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 14px;font-size:13px;font-weight:600;color:#40516b}
  .pe-heading strong{font-size:15px;color:#172742}
  .pe-criterion{display:flex;align-items:baseline;gap:10px;margin:6px 0 10px}
  .pe-criterion b,.pe-list li>span:first-child{flex:none}
  .pe-list{list-style:none;margin:4px 0 8px;padding:0}
  .pe-list li{display:flex;align-items:baseline;gap:10px;margin:0;padding:4px 0}
  .pe-list li+li,.pe-task+.pe-task{border-top:1px solid #edf0f4}
  .pe-list li>span:first-child{font-size:12px;font-weight:600}
  .pe-covered{color:#176744}.pe-missing{color:#b42332}
  .product-expected details{margin:5px 0;padding:0}
  .product-expected summary{cursor:pointer;color:#375592;font-weight:600;padding:3px 0}
  .pe-task{padding:4px 0}
  .pe-note{margin-top:5px;font-size:12px;color:#54657a}
  table.pe-compare{width:100%;min-width:0;table-layout:fixed;border-collapse:collapse;margin:10px 0;font-size:14px}
  .pe-compare th,.pe-compare td{vertical-align:top;text-align:left;white-space:normal;padding:10px 8px;border:0;border-bottom:1px solid #e1e6ec;line-height:1.6;overflow-wrap:anywhere}
  .pe-compare th{background:#f4f6f9;color:#36485e;font-size:13px;font-weight:600}
  .pe-compare th:first-child{width:66px}
  .pe-compare th:nth-child(2){width:46%}
  .pe-compare td:first-child{font-weight:600;white-space:nowrap;font-size:13px}
  .pe-compare .pe-covered{color:#166844}.pe-compare .pe-missing{color:#b42332}
  .pe-origin{color:#57677b;font-size:12px;margin-bottom:2px}
  .pe-verbatim{white-space:pre-wrap}
  .pe-record+.pe-record{margin-top:7px}
  .pe-record img{display:block;max-width:100%;height:auto}
  .pe-compare details{padding:0;border:0;margin:0}
  .pe-compare summary{padding:0}
  .pe-compare details[open] summary{margin-bottom:6px}
  @media(max-width:520px){
   .pe-compare thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
   table.pe-compare,.pe-compare tbody,.pe-compare tr,.pe-compare td{display:block;width:auto}
   .pe-compare tr{padding:9px 0;border-top:1px solid #dce4ec}
   .pe-compare td{border:0;padding:2px 0}
   .pe-compare td:nth-child(2)::before,.pe-compare td:last-child::before{display:block;font-size:12px;font-weight:600;color:#495b70}
   .pe-compare td:nth-child(2)::before{content:'原始业务数据'}
   .pe-compare td:last-child::before{content:'评测要点';margin-top:4px}
  }
  @media(max-width:450px){.pe-criterion{display:block}.pe-criterion b{display:block}.pe-list li{gap:7px}}
 `);
 doc.head.append(style);
 if(original)original.replaceWith(section);
 else card.prepend(section);
}
// Only compact the embedded view. Standalone evidence keeps its original context.
export function compactEvidence(doc,row){
 const body=doc?.body;
 if(!body||body.dataset.compact)return;
 if(!body.dataset.requirementCase&&row.suite==='product_evaluation'&&row.product_expectation){
  if(!row.evidence_digest||!doc.location.pathname.endsWith('/'+row.evidence_digest.slice(0,24)+'.html'))return;
  body.dataset.compact='true';
  showProductExpectation(doc,body,row);
  const frame=doc.defaultView.frameElement;
  if(frame){
   const resize=()=>{frame.style.height=(body.getBoundingClientRect().height+32)+'px'};
   new ResizeObserver(resize).observe(body);resize();
  }
  return;
 }
 if(body.dataset.requirementCase!==row.case_id)return;
 const card=body.querySelector('[data-complete-execution]>.failure-card');
 if(!card)return;
 body.dataset.compact='true';
 body.style.padding='0';
 const source=doc.createElement('details');
 const summary=doc.createElement('summary');
 summary.textContent='来源映射与原始执行信息';
 source.append(summary);
 for(const node of body.querySelectorAll(':scope>h2,:scope>p:has(>b:first-child)')){
  if(node.matches('h2')||/^(原执行时间|Session ID)/.test(node.textContent.trim()))source.append(node);
 }
 const mapping=card.querySelector(':scope>section:first-child');
 if(mapping?.querySelector('h3')?.textContent.trim()==='来源映射')source.append(mapping);
 const head=card.querySelector(':scope>.failure-head');
 if(head)source.append(head);
 const review=card.querySelector(':scope>.business-review');
 const clean=s=>String(s||'').replace(/\s+/g,'');
 if(review&&clean(review.textContent).replace(/^业务复评[：:]/,'')===clean(row.current_reason||row.reason))source.append(review);
 const elapsed=card.querySelector(':scope>.failure-stats>span:first-child');
 if(elapsed?.textContent.startsWith('执行耗时')&&Number.isFinite(row.latency_ms))source.append(elapsed);
 if(source.children.length>1)card.append(source);
 showToolFlow(doc,card,row);
 showProductExpectation(doc,card,row);
 const turns=[...card.querySelectorAll(':scope>.failure-turn')].filter(t=>/·\s*(ask|continue)\s*$/i.test(t.querySelector('h4')?.textContent||''));
 if(!turns.length)return;
 const style=doc.createElement('style');
 style.textContent=`
 .tool-flow{padding:10px 0 14px;overflow-wrap:anywhere}
 .tool-flow p{margin:4px 0}
 .tool-flow small,.tool-timing-table code{color:#58677b;font-size:12px}
 .tool-timing-table code{display:block;overflow-wrap:anywhere;max-width:19em}
 .tool-timing-table th{white-space:nowrap}
 .tool-timing-table td:nth-child(3){min-width:9em}
 .actual-turn{background:#fff3e5;box-shadow:inset 3px 0 #ee963c;padding:12px 16px;margin:12px 0;overflow-wrap:anywhere}
 .actual-turn>h4{margin:0 0 8px;font-size:14px;color:#874612}
 .actual-turn>p{margin:6px 0;white-space:pre-wrap}
 .actual-turn:has(>.assistant-output){padding-bottom:0}
 .actual-turn>.assistant-output{margin:12px -16px 0;padding:12px 16px;background:#edf9f1;box-shadow:inset 3px 0 #36a36a}
 .assistant-output>h4{color:#17633c;font-size:14px;margin:0 0 8px}
 .assistant-output>.answer-box{background:transparent;border:0;padding:0;margin:0;overflow-wrap:anywhere}
 .actual-turn>.id-line{font-size:12px;color:#705f50}
 `;
 doc.head.append(style);
 turns.forEach((turn,i)=>{
  turn.classList.add('actual-turn');
  const title=turn.querySelector('h4');
  title.title=title.textContent;
  title.textContent='实际追问流程'+(turns.length>1?' · 第 '+(i+1)+' 轮':'');
  const answer=turn.querySelector(':scope>.answer-box');
  if(!answer)return;
  const output=doc.createElement('section');
  output.className='assistant-output';
  const heading=doc.createElement('h4');
  heading.textContent=i===turns.length-1?'AI助手最终输出':'AI助手本轮输出';
  answer.before(output);
  output.append(heading,answer);
 });
}

export function installModelSelector({catalog,getRows,openReview,matchesFailure,env,BusinessFilter,sections,readabilityEditor}){
 if(catalog?.contract!=='agent_evaluation.model_reports.v1'||!catalog.profiles?.length)return null;
 const profiles=catalog.profiles,keys=new Set(profiles.map(p=>p.id)),requested=[...new Set((new URL(location.href).searchParams.get('models')||'').split(',').filter(Boolean))];
 let unavailable=requested.some(k=>!keys.has(k));
 let selected=requested.filter(k=>keys.has(k));
 if(!selected.length)selected=[catalog.default_model||profiles[0].id];
 const picker=document.createElement('details');picker.id='agent-model-selector';picker.innerHTML='<summary aria-label="选择评测模型（可多选）"><span></span></summary><div class="eg-model-options" role="group" aria-label="评测模型">'+profiles.map(p=>`<label><input type="checkbox" value="${p.id}"><span><b>${esc(p.label)}</b><small>${esc(p.latest_version||'版本未采集')}</small></span></label>`).join('')+'<small class="eg-model-hint">单选查看对应模型的最新报告，多选并列比较指标。</small></div>';
 const refresh=()=>{const label=unavailable?'该模型暂无评测报告':selected.length===1?'评测模型：'+profiles.find(p=>p.id===selected[0]).label:'评测模型：已选 '+selected.length+' 项';const text=picker.querySelector('summary span');if(text.textContent!==label)text.textContent=label;for(const input of picker.querySelectorAll('input'))input.checked=!unavailable&&selected.includes(input.value);};refresh();
 function syncLocation(){
  const values=[...new Set((new URL(location.href).searchParams.get('models')||'').split(',').filter(Boolean))];
  unavailable=values.some(value=>!keys.has(value));selected=values.filter(value=>keys.has(value));
  if(!selected.length)selected=[catalog.default_model||profiles[0].id];refresh();
  if(browser){search.value='';browser.status='';syncFiltersFromUrl();}
 }
 picker.addEventListener('change',e=>{if(e.target.type!=='checkbox')return;
  const next=[...picker.querySelectorAll('input:checked')].map(n=>n.value);if(!next.length){refresh();return;}selected=next;unavailable=false;
  const u=new URL(location.href);u.searchParams.set('models',selected.join(','));for(const key of ['view','metric','metricFailures','drill','part','resultStatus','modelCase','requirements','cases','severity','classification','resolution','transition'])u.searchParams.delete(key);u.hash=document.body.hasAttribute('data-business-overview')?'':'charts';history.replaceState(history.state,'',u);refresh();if(browser){search.value='';syncFiltersFromUrl();}window.dispatchEvent(new Event('agent-model-selection'));
 });
 document.addEventListener('pointerdown',e=>{if(!picker.contains(e.target))picker.open=false;});picker.addEventListener('keydown',e=>{if(e.key==='Escape'){picker.open=false;picker.querySelector('summary').focus();}});
 const browserRoot=document.createElement('div');browserRoot.id='agent-model-result-browser';let browser=null,renderKey='',renderRows=null;
 function fitReport(){
  if(!browserRoot.isConnected)return;
  let bottom=innerHeight-16,bar=document.querySelector('a[href*="allurereport.org"]')?.parentElement;
  for(let i=0;bar&&i<3;i++,bar=bar.parentElement){const box=bar.getBoundingClientRect();if(box.top>innerHeight/2&&box.width>innerWidth*.6)bottom=Math.min(bottom,box.top-16);}
  const height=Math.max(200,Math.floor(bottom-browserRoot.getBoundingClientRect().top)),value=height+'px';
  if(browserRoot.style.getPropertyValue('--agent-model-browser-height')!==value)browserRoot.style.setProperty('--agent-model-browser-height',value);
 }
 window.addEventListener('resize',fitReport);
 const controls=document.createElement('div');controls.className='case-filters';
 controls.innerHTML=`<div class="business-scope-note" data-model-section-note hidden><span></span><button type="button" data-clear-section>查看全部业务</button></div><input type="search" data-model-search aria-label="搜索模型测试报告" placeholder="搜索用例编号、场景或判定原因"><div class="agent-report-filter-bar">
  <select data-model-filter="resolution" aria-label="Resolution"><option value="">Resolution：全部</option><option value="unresolved">无解决方案</option><option disabled>Issue（未采集）</option><option disabled>Muted（未采集）</option><option disabled>Accepted（未采集）</option></select>
  <select data-model-filter="transition" aria-label="过渡"><option value="">过渡：全部</option><option disabled>新的（未采集）</option><option value="fixed">已修复</option><option value="regressed">已回归</option><option value="broken">已损坏</option></select>
  <select data-model-filter="severity" aria-label="严重程度"><option value="">严重程度：全部</option><option value="critical">严重（P0）</option><option value="normal">正常（P1/P2）</option></select>
  <select data-model-filter="classification" aria-label="分类"><option value="">分类：全部</option><option value="Product errors">Product errors</option></select>
  <details data-model-business></details><details data-model-case></details><button type="button" data-model-clear>清除筛选</button></div>`;
 const search=controls.querySelector('[data-model-search]');let businessFilter,caseFilter,filterModel='';
 const sectionId=()=>new URL(location.href).searchParams.get('section')||'';
 const scopedCache=new Map();
 const sectionLabel=()=>sectionId().split(',').filter(Boolean).map(key=>sections?.sections?.find(s=>s.id===key)?.name||'未找到业务模块').join('、');
 const scopedModelRows=id=>{
  const rows=getRows(id),section=sectionId(),cached=scopedCache.get(id);
  if(cached?.rows===rows&&cached.section===section)return cached.result;
  const selectedSections=new Set(section.split(',').filter(Boolean));
  const result=section?rows.filter(row=>selectedSections.has(sections?.models?.[id]?.[row.case_id])):rows;
  scopedCache.set(id,{rows,section,result});return result;
 };
 const filterValues=()=>new URL(location.href).searchParams;
 const scopeBar=document.createElement('label');
 scopeBar.className='metric-scope';scopeBar.hidden=true;controls.prepend(scopeBar);
 scopeBar.onchange=e=>{
  const url=new URL(location.href);url.searchParams.set('part',e.target.value);url.searchParams.delete('modelCase');
  const origin=history.state?.metricOrigin;
  history.pushState({...history.state,metricOrigin:origin?{...origin,steps:origin.steps+1}:null},'',url);browser.status='';renderBrowser(true);
 };
 const saveList=(key,values)=>{const url=new URL(location.href);if(values.length)url.searchParams.set(key,values.join(','));else url.searchParams.delete(key);history.replaceState(history.state,'',url);renderBrowser(true);};
 function syncFiltersFromUrl(){
  const params=filterValues();businessFilter?.setSelected((params.get('requirements')||'').split(',').filter(Boolean));caseFilter?.setSelected((params.get('cases')||'').split(',').filter(Boolean));
  for(const input of controls.querySelectorAll('[data-model-filter]'))input.value=params.get(input.dataset.modelFilter)||'';
  if(browser)browser.status=params.get('resultStatus')||'';
 }
 search.oninput=()=>renderBrowser(true);
 controls.querySelector('[data-clear-section]').onclick=()=>{const url=new URL(location.href);url.searchParams.delete('section');history.replaceState(history.state,'',url);renderBrowser(true);window.dispatchEvent(new Event('agent-model-selection'));};
 controls.addEventListener('change',event=>{const input=event.target.closest('[data-model-filter]');if(!input)return;const url=new URL(location.href);if(input.value)url.searchParams.set(input.dataset.modelFilter,input.value);else url.searchParams.delete(input.dataset.modelFilter);history.replaceState(history.state,'',url);renderBrowser(true);});
 controls.querySelector('[data-model-clear]').onclick=()=>{search.value='';businessFilter?.setSelected([]);caseFilter?.reset();if(browser)browser.status='';const url=new URL(location.href);for(const key of ['metric','metricFailures','drill','part','resultStatus','requirements','cases','severity','classification','resolution','transition'])url.searchParams.delete(key);history.replaceState(history.state,'',url);syncFiltersFromUrl();renderBrowser(true);};
 function renderBrowser(force=false){
  if(!browser){const api=window.AgentTestBrowser;
   businessFilter=new BusinessFilter(controls.querySelector('[data-model-business]'),scopedModelRows(selected[0]),values=>saveList('requirements',values));
   caseFilter=new api.CaseIdFilter(controls.querySelector('[data-model-case]'),values=>saveList('cases',values));
   caseFilter.setRows(scopedModelRows(selected[0]));syncFiltersFromUrl();
   browser=new api.ResultBrowser({root:browserRoot,controls,readabilityScore,groupBy:r=>[r.requirement||r.module||'业务用例',r.suite||'用例'],
    refreshDetail:readabilityEditor,
    detail:(row,tab,slot)=>{
     if(tab==='overview'){
      slot.innerHTML=`<section class="rb-meta-block"><h3>执行信息</h3>${api.executionFields(row,[['模型',row.model],['版本',row.prompt_version||'未采集'],['实际执行时间',api.time(row.executed_at)],['来源报告',row.source.id]])}</section>${retrievalDetail(row)}<section class="rb-description rb-conclusion"><h3>当前结论</h3><p>${esc(row.current_reason||row.reason)}</p></section>`;
      const f=document.createElement('iframe');f.className='rb-evidence-frame';f.title=row.case_id+' 完整执行证据';const evidenceURL=new URL(row.evidence_url,location.href);if(row.evidence_digest)evidenceURL.searchParams.set('evidence',row.evidence_digest);f.addEventListener('load',()=>compactEvidence(f.contentDocument,row));f.src=evidenceURL.href;f.referrerPolicy='no-referrer';slot.append(f);
      bindRetrievalFilters(slot);
     }else if(tab==='history')slot.innerHTML='<p class="rb-note">原执行和人工审计保留在本次来源报告，模型切换不创建新执行。</p><a href="'+esc(row.source_case_url)+'">查看原报告与复核审计</a>';
     else slot.innerHTML='<p class="rb-note">完整回答、请求响应、Trace和附件保留在概览中的原始执行证据。</p>';
     readabilityEditor?.(row,tab,slot);
    },
    statusControl:r=>window.AgentReviewControls.select({...r,status:r.current_status||r.status},{title:'在对应模型的原始报告中复核'}),
    onSelect:id=>{const u=new URL(location.href);if(id)u.searchParams.set('modelCase',id);else u.searchParams.delete('modelCase');history.replaceState(history.state,'',u);}});
   browserRoot.addEventListener('change',e=>{const select=e.target.closest('[data-inline-review-status]');if(!select)return;const row=getRows(selected[0]).find(r=>r.case_id===select.dataset.inlineReviewStatus);if(row){const value=select.value;select.value=row.current_status||row.status;openReview(row,value);}});
   const selectSummary=e=>{const item=e.target.closest('.rb-summary .rb-metric,.rb-summary .rb-total');if(!item)return;const status=item.dataset.summaryStatus||'';browser.status=browser.status===status?'':status;browser.renderList();decorateSummary();};
   browserRoot.addEventListener('click',selectSummary);
   browserRoot.addEventListener('click',e=>{if(e.target.closest('[data-rb-status]'))decorateSummary();});
   browserRoot.addEventListener('keydown',e=>{if(e.target.closest('.rb-summary .rb-metric,.rb-summary .rb-total')&&['Enter',' '].includes(e.key)){e.preventDefault();selectSummary(e);}});
  }
  const rows=scopedModelRows(selected[0]),section=sectionId(),filterScope=selected[0]+'|'+section;
  const sectionNote=controls.querySelector('[data-model-section-note]');sectionNote.hidden=!section;
  if(section)sectionNote.querySelector('span').textContent='当前业务模块：'+sectionLabel();
  if(filterModel!==filterScope){
   filterModel=filterScope;businessFilter.setRows(rows);caseFilter.setRows(rows);
   const transition=controls.querySelector('[data-model-filter="transition"]');
   transition.disabled=!rows.some(row=>row.transition?.kind);
   transition.options[0].textContent=transition.disabled?'过渡：未采集':'过渡：全部';
   transition.title=transition.disabled?'未采集同一模型可核验的状态变化':'按同一模型可核验的历史状态变化筛选';
   syncFiltersFromUrl();
  }
  const q=search.value.trim().toLowerCase(),params=filterValues(),metric=params.get('metricFailures')==='1'?params.get('metric')||'overall':'';
  const listParams=new URLSearchParams(params);listParams.delete('modelCase');
  const signature=JSON.stringify([selected,listParams.toString(),q]);
  if(!force&&signature===renderKey&&renderRows===rows)return;renderKey=signature;renderRows=rows;
  const status=r=>r.current_status||r.status;
  const failed=r=>['fail','broken','pending_fix'].includes(status(r));
  const drill=params.get('drill');
  scopeBar.hidden=!drill;
  let allowed=null;
  if(drill){
   const d=drilldown(rows,drill)||{label:'指标已失效',all:[]};
   const negative=['task_unauthorized','task_hallucination','recall_incomplete'].includes(drill);
   const options=d.mean?{no:drill==='product_precision'?'有多召回':'有漏召回',yes:drill==='product_precision'?'无多召回':'无漏召回',sample:'计入均值',missing:'待补证',unneeded:'无需召回',...(drill==='product_precision'?{empty:'未召回'}:{}),all:'全部适用'}:
    {yes:d.detail||!d.no?'已采集样本':negative?'发生异常':'计入分子',no:negative?'未发生异常':'未达标',missing:'待补证',all:'全部适用'};
   const requested=params.get('part');
   const hasVerdicts=Array.isArray(d.no)&&(d.yes.length+d.no.length>0);
   const part=Object.hasOwn(options,requested)&&Array.isArray(d[requested])?requested:
    hasVerdicts?(negative?'yes':'no'):d.yes?.length?'yes':d.missing?.length?'missing':'all';
   allowed=new Set(d[part]);
   const select=document.createElement('select');select.setAttribute('aria-label','指标用例范围');
   for(const [k,label] of Object.entries(options))if(Array.isArray(d[k]))select.add(new Option(label+' ('+d[k].length+')',k));
   select.value=part;scopeBar.replaceChildren(document.createTextNode(d.label),select);
  }
  const scoped=rows.filter(r=>(!allowed||allowed.has(r.case_id))&&(!businessFilter.selected.size||businessFilter.selected.has(r.requirement))&&(!caseFilter.selected.size||caseFilter.selected.has(r.case_id))&&(!params.get('severity')||(r.priority==='P0'?'critical':'normal')===params.get('severity'))&&(!params.get('classification')||params.get('classification')==='Product errors'&&failed(r))&&(!params.get('resolution')||params.get('resolution')==='unresolved'&&failed(r))&&(!params.get('transition')||(r.transition?.kind===params.get('transition')&&r.transition.latest_status===status(r)))&&(!metric||matchesFailure(r,metric)));
  const matches=scoped.filter(r=>!q||[r.case_id,r.title,r.scenario,r.reason,r.current_reason].join(' ').toLowerCase().includes(q));
  browser.update(matches,scoped);decorateSummary();const id=params.get('modelCase');if(id&&!browser.selected)browser.select(id,false);
 }
 function decorateSummary(){for(const item of browserRoot.querySelectorAll('.rb-summary .rb-metric,.rb-summary .rb-total')){const status=item.classList.contains('rb-total')?'':[...item.classList].find(name=>name!=='rb-metric');item.dataset.summaryStatus=status;item.setAttribute('role','button');item.setAttribute('tabindex','0');item.setAttribute('aria-pressed',String(browser.status===status));}}
 window.addEventListener('message',e=>{if(e.origin!==location.origin||e.data?.type!=='agent-report:height'||!Number.isFinite(e.data.height))return;const f=browserRoot.querySelector('iframe');if(f&&e.source===f.contentWindow){const height=Math.min(150000,Math.max(350,e.data.height+16))+'px';if(f.style.height!==height)f.style.height=height;}});
 return {
  mount(nav){if(nav.parentElement){nav.parentElement.dataset.modelNavHost='';const tools=document.querySelector('.requirement-tools');let bar=nav.parentElement;while(bar&&tools&&!bar.contains(tools))bar=bar.parentElement;if(bar&&bar!==document.body&&bar.id!=='app')bar.dataset.modelNavBar='';if(tools?.parentElement)tools.parentElement.dataset.modelNavActions='';}if(picker.parentElement!==nav.parentElement)nav.after(picker);refresh();},
  get profiles(){return unavailable?[]:selected.map(id=>profiles.find(p=>p.id===id));},
  get unavailable(){return unavailable;},
  get multi(){return selected.length>1;},
  get isReport(){return selected.length===1&&new URL(location.href).searchParams.get('view')==='cases';},
  get key(){return selected.join(',');},
  get sections(){return sections?.sections||[];},
  syncLocation,
  rows:id=>scopedModelRows(id),
  allRows:id=>getRows(id),
  get sectionLabel(){return sectionLabel();},
  renderReport(container){if(browserRoot.parentElement!==container)container.append(browserRoot);renderBrowser();fitReport();},
  detachReport(){browserRoot.remove();},
 };
}
