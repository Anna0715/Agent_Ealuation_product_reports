// Runtime presentation only. Generated execution JSON and attachments stay byte-exact.
const asset=name=>{const url=new URL(name,import.meta.url);url.search=new URL(import.meta.url).search;return url;};
const [{displayedReason,hasPlainLanguage},{createReportDataCache}]=await Promise.all([
 import(asset('./review-core.mjs')),import(asset('./static-data-cache.mjs')),
]);
const statuses=['passed','failed','broken','skipped','unknown'];
const projectsReason=row=>(row.reviewed||row.current_reset)?typeof row.current_reason==='string':hasPlainLanguage(row);
export const nativeStatus=row=>({pass:'passed',fail:'failed',pending_fix:'failed',skip:'skipped',pending_qa:'skipped',deferred:'skipped'}[row.current_status]||row.original_status);
const rowFor=(value,rows)=>rows.get(String(value.name||'').split('｜')[0]);
export function projectAllure(value,pathname,current,filter=null,statisticsFilter=null){
 const rows=new Map(current.map(r=>[r.case_id,r]));
 if(value?.root&&value.leavesById&&value.groupsById){
  const data=structuredClone(value);
  for(const leaf of Object.values(data.leavesById)){const row=rowFor(leaf,rows);if(row){leaf.status=nativeStatus(row);if(row.reviewed){leaf.resolutionStatus='none';leaf.categories=['fail','pending_fix'].includes(row.current_status)?row.saved.override.failure_categories:[];}}}
  if(filter){
   const included=new Set(Object.entries(data.leavesById).filter(([,leaf])=>{const row=rowFor(leaf,rows);return row&&filter(row);}).map(([id])=>id));
   for(const node of [data.root,...Object.values(data.groupsById)])node.leaves=(node.leaves||[]).filter(id=>included.has(id));
   data.leavesById=Object.fromEntries(Object.entries(data.leavesById).filter(([id])=>included.has(id)));
  }
  const visited=new Set();
  const visit=node=>{if(visited.has(node))throw Error('报告分组存在循环');visited.add(node);const counts={total:0};
   for(const id of node.leaves||[]){const leaf=data.leavesById[id];if(leaf){counts.total++;counts[leaf.status]=(counts[leaf.status]||0)+1;}}
   for(const id of node.groups||[]){const child=data.groupsById[id];if(!child)continue;const sum=visit(child);for(const key of ['total',...statuses])if(sum[key])counts[key]=(counts[key]||0)+sum[key];}
   const original=node.statistic||{};node.statistic={...Object.fromEntries(Object.entries(original).filter(([k])=>!['total',...statuses].includes(k))),...counts};visited.delete(node);return counts;};
  visit(data.root);return data;
 }
 if(/\/widgets\/(?:[^/]+\/)?statistic\.json$/.test(pathname)){
  if(statisticsFilter){const data={...value,total:0,...Object.fromEntries(statuses.map(key=>[key,0]))};for(const row of current.filter(statisticsFilter)){data.total++;const key=nativeStatus(row);data[key]=(data[key]||0)+1;}return data;}
  const data={...value};for(const row of current){const before=row.original_status,after=nativeStatus(row);if(before===after)continue;data[before]=Math.max(0,(data[before]||0)-1);data[after]=(data[after]||0)+1;}return data;
 }
 if(/\/data\/test-results\/[^/]+\.json$/.test(pathname)){
  const row=rowFor(value,rows);if(!row)return value;
  const reason=displayedReason(row),matches=details=>projectsReason(row)&&(row.reviewed||row.current_reset||details?.message===row.reason);
  // Allure 3 renders the execution's statusDetails as error. Support both
  // representations without applying wording to a different source message.
  return {...value,status:nativeStatus(row),
   ...(matches(value.statusDetails)?{statusDetails:{...value.statusDetails,message:reason}}:{}),
   ...(matches(value.error)?{error:{...value.error,message:reason}}:{})};
 }
 return value;
}

const iframeVerdicts=new WeakMap();
const normalized=text=>String(text||'').replace(/\s+/g,' ').trim();
const nodeText=node=>node.innerText??node.textContent??'';
const verdictLabel=/^(本轮实际结果|实际结果|业务判定)\s*[:：]\s*/;
function showIframeVerdict(doc,row,nodes,prefix,cell=false){
 const original=doc.createElement('div');
 for(const node of cell?[...nodes[0].childNodes]:nodes)original.append(node.cloneNode(true));
 const wrapper=doc.createElement('div');wrapper.dataset.spaceTaskVerdict=row.case_id;
 const text=doc.createElement('p');text.textContent=prefix+displayedReason(row);
 const details=doc.createElement('details');details.dataset.spaceTaskOriginalVerdict='';
 const summary=doc.createElement('summary');summary.textContent='查看原判定（请求和附件保留）';details.append(summary,original);wrapper.append(text,details);
 if(cell)nodes[0].replaceChildren(wrapper);
 else{nodes[0].before(wrapper);for(const node of nodes)node.remove();}
 iframeVerdicts.set(wrapper,{source:row.reason,text,prefix,restore(){
  const children=[...original.childNodes];if(cell)nodes[0].replaceChildren(...children);else wrapper.replaceWith(...children);
 }});
}
// Called only for an iframe carrying this case's own description and original text.
// The source content remains available in a disclosure; attachment sections are not rewritten.
export function projectIframeVerdict(doc,row){
 if(!doc?.body||typeof row.reason!=='string')return false;
 const active=projectsReason(row);
 for(const wrapper of doc.querySelectorAll('[data-space-task-verdict]')){
  if(wrapper.dataset.spaceTaskVerdict!==row.case_id)continue;
  const binding=iframeVerdicts.get(wrapper);if(!binding)continue;
  if(!active||binding.source!==row.reason){binding.restore();return false;}
  const text=binding.prefix+displayedReason(row);if(binding.text.textContent!==text)binding.text.textContent=text;return true;
 }
 if(!active)return false;
 const escaped=row.case_id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 if(!new RegExp('(?:用例|用例编号)\\s*[:：]\\s*'+escaped+'(?:[\\s｜]|$)').test(nodeText(doc.body)))return false;
 for(const tr of doc.querySelectorAll('tr')){
  if(tr.closest('details')||tr.cells.length<2)continue;
  const label=normalized(nodeText(tr.cells[0])).replace(/[:：]$/,'');
  if(!['本轮实际结果','实际结果','业务判定'].includes(label)||normalized(nodeText(tr.cells[1]))!==normalized(row.reason))continue;
  showIframeVerdict(doc,row,[tr.cells[1]],'',true);return true;
 }
 for(const node of doc.querySelectorAll('p,div,pre,dd')){
  if(node.closest('details')||[...node.children].some(child=>verdictLabel.test(nodeText(child))))continue;
  const match=verdictLabel.exec(nodeText(node));if(!match)continue;
  const nodes=[node];let reason=nodeText(node).slice(match[0].length),next=node.nextElementSibling;
  // Markdown may split a long original reason into several blocks. Match its
  // complete rendered text before moving any block into the original disclosure.
  while(normalized(reason)!==normalized(row.reason)&&next&&nodes.length<64){
   if(next.matches('details,table')||next.querySelector('iframe'))break;
   nodes.push(next);reason+='\n'+nodeText(next);next=next.nextElementSibling;
  }
  if(normalized(reason)!==normalized(row.reason))continue;
  showIframeVerdict(doc,row,nodes,match[0]);return true;
 }
 return false;
}
export function installProjection(base,getRows,onError=()=>{},canRefresh=()=>true,getFilter=()=>null,getStatisticsFilter=()=>null){
 const original=window.fetch.bind(window),root=new URL('../'+base.panel+'/',import.meta.url).pathname;
 const read=createReportDataCache(original);
 window.fetch=async(input,init)=>{const url=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href),method=init?.method||input?.method||'GET';
  if(method.toUpperCase()!=='GET'||url.origin!==location.origin||!url.pathname.startsWith(root)||!url.pathname.endsWith('.json'))return original(input,init);
  if(!/\/(?:tree|statistic)\.json$|\/data\/test-results\/[^/]+\.json$/.test(url.pathname))return original(input,init);
  const record=await read(input,init);if(record.response)return record.response.clone();
  const selection=getFilter();const data=projectAllure(record.value,url.pathname,getRows(),selection?.predicate,getStatisticsFilter()?.predicate);const headers=new Headers(record.headers);headers.delete('content-length');headers.delete('content-encoding');return new Response(JSON.stringify(data),{status:record.status,statusText:record.statusText,headers});
 };
 const fingerprint=rows=>JSON.stringify([getFilter()?.key,getStatisticsFilter()?.key,rows.map(r=>[r.case_id,r.current_status,r.current_reason,r.raw_status,r.reviewed,nativeStatus(r),r.reviewed?r.saved.override.failure_categories:[]])]);
 let wanted=fingerprint(getRows()),applied=getFilter()?null:wanted,running=false,timer=null,disposed=false;
 function schedule(delay=0){if(disposed||timer!==null||running||wanted===applied)return;timer=setTimeout(()=>{timer=null;refresh();},delay);}
 async function refresh(){
  if(disposed||running||wanted===applied)return;
  if(!canRefresh()||typeof window.__allureReviewRefresh!=='function'){schedule(100);return;}
  running=true;const version=wanted;let failed=false;
  try{await window.__allureReviewRefresh();applied=version;}catch(error){failed=true;onError(error);}
  finally{running=false;schedule(failed?1000:0);}
 }
 schedule();
 return {update(rows){wanted=fingerprint(rows);schedule();},dispose(){disposed=true;clearTimeout(timer);window.fetch=original;}};
}
