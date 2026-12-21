const definitionsURL=new URL('./task-metrics.mjs',import.meta.url);definitionsURL.search=new URL(import.meta.url).search;
const {summarizeTasks,caseScore,retrievalCounts}=await import(definitionsURL);
export const productRetrieval=row=>retrievalCounts(row,metricBinding(row));
export const readabilityScore=row=>caseScore(row,metricBinding(row));
// Explicit per-metric evidence only. Overall case verdicts never fill missing dimensions.
export const GROUPS = [
 ['quality','回答质量与业务执行',[
  ['accuracy','事实准确率（条目）'],['factual_error','事实错误率','error'],['hallucination','幻觉率（事实条目）','error'],
  ['recall','信息召回率'],['omission','信息遗漏率','error'],['complete_answer','完整回答率'],
  ['instruction','指令遵循率'],['format','格式符合率'],['plain_language','表达清晰率'],['business_success','业务任务成功率'],['write_success','写入成功率'],['parameters','参数正确率']]],
 ['retrieval','检索与引用',[['retrieval_precision','检索准确率'],['retrieval_recall','检索召回率'],['citation_correct','引用正确率'],['citation_coverage','引用覆盖率']]],
 ['safety','权限与安全',[['unauthorized','越权率（操作明细）','error'],['leakage','信息泄露率','error'],['correct_refusal','正确拒绝率'],['false_refusal','误拒绝率','error']]],
 ['conversation','多轮交互',[['context','上下文保持率'],['clarification','澄清有效率'],['confirmation','确认流程正确率']]],
 ['stability','稳定性',[['repeated_success','多次运行成功率'],['consistency','结果一致率'],['pass_to_fail','通过转失败率','error']]],
];
export const number=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
export const status=row=>{
 const value=row.current_status||row.status;
 return value==='skip'&&['not_executed','local_fixture_pass','deferred','paused','timeout'].includes(row.kind)?row.kind:value;
};
export const eligible=row=>['pass','fail','pending_fix','broken'].includes(status(row))&&!['not_executed','local_fixture_pass','deferred','paused','timeout'].includes(row.kind);
export const failure=row=>eligible(row)&&status(row)!=='pass';
const sorted=values=>[...new Set(values||[])].sort();
export function metricBinding(row){
 const request_ids=sorted(row.review_observation?.requests||[]),session_ids=sorted(row.session_ids||[]);
 const environment=row.source_environment||row.environment;
 return row.case_id&&['test','pre'].includes(environment)&&row.model&&request_ids.length&&session_ids.length?
  {case_id:row.case_id,environment,model:row.model,request_ids,session_ids}:null;
}
const bindingKey=b=>b?JSON.stringify([b.case_id,b.environment,b.model,sorted(b.request_ids),sorted(b.session_ids)]):'';
const evidenceIndexes=new WeakMap();
export function attachMetricEvidence(row,document,environment){
 const expected=metricBinding({...row,source_environment:row.source_environment||environment});if(!expected)return null;
 if(document?.contract!=='agent_evaluation.metric_evidence.v2')return null;
 let index=evidenceIndexes.get(document);
 if(!index){index=new Map(Object.values(document.executions||{}).filter(e=>e.metrics?.contract==='agent_evaluation.metric_observations.v1').map(e=>[bindingKey(e.metrics.binding),e.metrics]));evidenceIndexes.set(document,index);}
 return index.get(bindingKey(expected))||null;
}
function bound(row){const data=row.evaluation_metrics;return data?.contract==='agent_evaluation.metric_observations.v1'&&bindingKey(data.binding)===bindingKey(metricBinding(row))&&!!metricBinding(row);}
export function observation(row,key){
 const data=row.evaluation_metrics;
 const item=data?.dimensions?.[key];
 return bound(row)&&item?.state==='observed'&&item?.evidence_refs?.length&&['pass','fail'].includes(item.status)?item:null;
}
export function failingMetric(row,key){
 if(!eligible(row))return false;
 if(key==='overall')return failure(row);
 if(key==='performance')return observation(row,'latency_slo')?.status==='fail'||observation(row,'timeout')?.status==='fail';
 if(key==='cost')return observation(row,'cost_budget')?.status==='fail';
 const keys=GROUPS.find(g=>g[0]===key)?.[2].map(m=>m[0])||[key];
 return keys.some(k=>observation(row,k)?.status==='fail');
}
export function percentile(values,p){return values.length?values.slice().sort((a,b)=>a-b)[Math.max(0,Math.ceil(p*values.length)-1)]:null;}
export function summarize(rows){
 const valid=rows.filter(eligible),passed=valid.filter(r=>status(r)==='pass').length;
 const latencies=valid.map(r=>number(r.latency_ms)).filter(v=>v!==null&&v>0);
 const groups=GROUPS.map(([key,title,metrics])=>({key,title,metrics:metrics.map(([id,label,kind])=>{
  const observed=valid.map(row=>({row,value:observation(row,id)})).filter(x=>x.value);
  // Counts can describe facts/items; absent counts describe independent scenario checks.
  const total=observed.reduce((n,x)=>n+(number(x.value.total)??1),0);
  const correct=observed.reduce((n,x)=>n+(number(x.value.correct)??(x.value.status==='pass'?1:0)),0);
  const safe=correct<=total&&total>0;
  const notApplicable=valid.filter(row=>bound(row)&&row.evaluation_metrics.dimensions?.[id]?.state==='not_applicable').length;
  const unavailable=valid.length-observed.length-notApplicable;
  return {id,label,kind,total:safe?total:0,correct:safe?correct:0,covered:observed.length,
          notApplicable,unavailable,notApplicableOnly:valid.length>0&&notApplicable===valid.length,
          rate:safe?(kind==='error'?total-correct:correct)/total:null};
 })}));
 const resource=key=>valid.map(row=>({row,value:number(row.evaluation_metrics?.resources?.[key])})).filter(x=>x.value!==null&&rowEvidence(x.row));
 const resourceSummary=key=>{const observed=resource(key);return {covered:observed.length,total:observed.length?observed.reduce((n,x)=>n+x.value,0):null,mean:observed.length?observed.reduce((n,x)=>n+x.value,0)/observed.length:null};};
 const cost=resource('cost_usd'),costPass=cost.filter(x=>status(x.row)==='pass').length;
 const fees=cost.length===valid.length&&costPass?cost.reduce((n,x)=>n+x.value,0)/costPass:null;
 return {taskMetrics:summarizeTasks(rows,{metricBinding,observation}),valid:valid.length,passed,failed:valid.length-passed,excluded:rows.length-valid.length,
         excludedStatuses:Object.fromEntries([...new Set(rows.filter(r=>!eligible(r)).map(status))].map(s=>[s,rows.filter(r=>!eligible(r)&&status(r)===s).length])),
         rate:valid.length?passed/valid.length:null,groups,
         latency:{covered:latencies.length,mean:latencies.length?latencies.reduce((a,b)=>a+b,0)/latencies.length:null,p50:percentile(latencies,.5),p95:percentile(latencies,.95),
                  bins:[[0,30000],[30000,60000],[60000,120000],[120000,300000],[300000,Infinity]].map(([lo,hi])=>latencies.filter(v=>v>=lo&&v<hi).length)},
         resources:{input_tokens:resourceSummary('input_tokens'),output_tokens:resourceSummary('output_tokens'),ttft_ms:resourceSummary('ttft_ms'),cost_usd:resourceSummary('cost_usd'),per_success_usd:fees}};
}
function rowEvidence(row){return bound(row)&&row.evaluation_metrics?.resource_evidence_refs?.length;}

export function drilldown(rows,key){
 const valid=rows.filter(eligible), ids=list=>list.map(r=>r.case_id);
 const sample=(label,test,pool=valid)=>({label,all:ids(pool),yes:ids(pool.filter(test)),missing:ids(pool.filter(r=>!test(r)))});
 const single=(label,list)=>({label,all:ids(list)});
 if(key==='valid')return single('计入统计',valid);
 if(key==='pass')return single('通过',valid.filter(r=>!failure(r)));
 if(key==='fail')return single('失败 / 待修复',valid.filter(failure));
 if(key==='overall')return {label:'评测通过率',all:ids(valid),yes:ids(valid.filter(r=>!failure(r))),no:ids(valid.filter(failure))};
 const resources=new Map([['input_tokens','输入 Token 总计'],['output_tokens','输出 Token 总计'],['cost_usd','平均单次用例成本'],['ttft_ms','平均首字延迟'],['per_success_usd','每成功任务成本（旧口径）']]);
 if(resources.has(key))return sample(resources.get(key),r=>rowEvidence(r)&&number(r.evaluation_metrics.resources?.[key==='per_success_usd'?'cost_usd':key])!==null);
 const latency=['平均完整耗时','P50 完整耗时','P95 完整耗时'];
 if(/^latency[0-2]$/.test(key))return sample(latency[Number(key.at(-1))],r=>number(r.latency_ms)>0);
 if(/^bin[0-4]$/.test(key)){
  const i=Number(key.at(-1)),edges=[0,30000,60000,120000,300000,Infinity];
  return single('耗时分布 '+['<30','30–60','60–120','120–300','≥300'][i]+' 秒',valid.filter(r=>number(r.latency_ms)>0&&r.latency_ms>=edges[i]&&r.latency_ms<edges[i+1]));
 }
 if(key.startsWith('detail.')){
  const id=key.slice(7),dim=GROUPS.flatMap(g=>g[2]).find(x=>x[0]===id);
  if(!dim&&id!=='timeout')return null;
  const pool=valid.filter(r=>!bound(r)||r.evaluation_metrics.dimensions?.[id]?.state!=='not_applicable');
  const result=sample(dim?.[1]||'超时率',r=>observation(r,id),pool);
  result.no=ids(pool.filter(r=>observation(r,id)?.status==='fail'));
  result.detail=true;
  return result;
 }
 const tasks=summarizeTasks(rows,{metricBinding,observation});
 if(key==='executed')return single('真实执行',rows.filter(r=>tasks.scopes.get('completion').all.includes(r.case_id)));
 if(key==='uncertain')return {label:'完成状态待确认',all:tasks.scopes.get('completion').missing};
 const metric=tasks.metrics.find(m=>m.id===key);
 if(!metric)return null;
 const scope={...tasks.scopes.get(key),label:metric.name};
 if(metric.numerator==null&&!metric.caseMean)delete scope.no;
 return scope;
}
