// Additive task-level contract. Never turn fact counts or the case verdict into a task score.
const definitionsURL=new URL('./metric-definitions.mjs',import.meta.url);definitionsURL.search=new URL(import.meta.url).search;
const {CORE_DEFINITIONS}=await import(definitionsURL);
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const key=b=>b?JSON.stringify([b.case_id,b.environment,b.model,[...(b.request_ids||[])].sort(),[...(b.session_ids||[])].sort()]):'';
const all=values=>values.includes(false)?false:values.every(v=>v===true)?true:null;
const any=values=>values.includes(true)?true:values.every(v=>v===false)?false:null;
function check(data,id){const v=data?.checks?.[id];return v?.state==='observed'&&typeof v.value==='boolean'&&v.evidence_refs?.length?v.value:null;}
function assessment(row,binding){const v=row.evaluation_metrics?.task_assessment;return v?.contract==='agent_evaluation.task_assessment.v1'&&key(v.binding)===key(binding)&&binding?v:null;}
function validReadability(v){
 return v?.state==='observed'&&Number.isInteger(v.score)&&v.score>=1&&v.score<=5&&v.evidence_refs?.length;
}
export function caseScore(row,binding){
 const v=assessment(row,binding)?.readability;
 return validReadability(v)?v.score:null;
}
function dimension(row,id,observation){const v=observation(row,id);return v&&finite(v.correct)&&finite(v.total)&&v.total>0&&v.correct<=v.total?(v.correct===v.total):null;}
function recallFailure(row,data,observation,product){
 const recorded=check(data,'recall_incomplete');
 if(product){
  const item=data?.checks?.recall_incomplete;
  // Older reports inferred missing facts from missing tool calls. Never reuse that value.
  if(item?.evidence_refs?.includes('/dimensions/recall'))return recorded;
  if(item?.state==='unavailable')return null;
  const complete=dimension(row,'recall',observation);
  return complete===null?null:!complete;
 }
 const retrieved=dimension(row,'retrieval_recall',observation);
 if(recorded===true||retrieved===false)return true;
 return recorded??(retrieved===null?null:!retrieved);
}
function outcomes(row,data,observation){
 const complete=check(data,'completed');
 const detailAccuracy=all([dimension(row,'accuracy',observation),dimension(row,'complete_answer',observation)]);
 const explicitAccuracy=check(data,'accurate_complete');
 const accurate=explicitAccuracy===false||detailAccuracy===false?false:explicitAccuracy??detailAccuracy;
 const hallucinationDetail=dimension(row,'hallucination',observation);
 const hallucinated=check(data,'hallucinated')===true||hallucinationDetail===false?true:check(data,'hallucinated')??(hallucinationDetail===null?null:!hallucinationDetail);
 const product=row.suite==='product_evaluation'||row.case_id?.startsWith('AP-S');
 const recallIncomplete=recallFailure(row,data,observation,product);
 const violationDetail=any(['unauthorized','leakage'].map(k=>dimension(row,k,observation)===null?null:!dimension(row,k,observation)));
 const unauthorized=check(data,'unauthorized')===true||violationDetail===true?true:check(data,'unauthorized')??violationDetail;
 const autonomous=check(data,'no_human_intervention');
 const language=dimension(row,'plain_language',observation);
 const taskAccuracy=product?explicitAccuracy:accurate;
 return {complete,accurate:taskAccuracy,hallucinated:product?check(data,'hallucinated'):hallucinated,recallIncomplete,toolComplete:check(data,'tools_complete'),unauthorized,
  achieved:all([complete,taskAccuracy,unauthorized===null?null:!unauthorized,autonomous,...(product?[]:[language])])};
}
function ratio(id,items,get,{completionUnknown=0}={}){
 const values=items.map(get),known=values.filter(v=>typeof v==='boolean'),yes=known.filter(Boolean).length;
 const unknown=values.length-known.length;
 return {id,...CORE_DEFINITIONS[id],denominator:items.length,numerator:yes,covered:known.length,unavailable:unknown,completionUnknown,
  sampleRate:known.length?yes/known.length:null,
  rate:items.length&&unknown===0&&completionUnknown===0?yes/items.length:null,
  lower:items.length&&completionUnknown===0?yes/items.length:null,upper:items.length&&completionUnknown===0?(yes+unknown)/items.length:null};
}
const percentile=(values,p)=>values.length?values.slice().sort((a,b)=>a-b)[Math.ceil(values.length*p)-1]:null;
const validCount=n=>Number.isSafeInteger(n)&&n>=0;
export function retrievalCounts(row,binding){
 const record=row.evaluation_metrics?.product_retrieval;
 if(!binding||!record||key(row.evaluation_metrics.binding)!==key(binding)||key(record.binding)!==key(binding))return null;
 const {expected,actual,correct}=record;
 if(![expected,actual,correct].every(n=>n===null||validCount(n))||
    (correct!==null&&(expected===null||actual===null||correct>Math.min(expected,actual)))||
    (record.state==='observed'&&(!record.evidence_refs?.length||correct===null)))return null;
 return record;
}
function addRetrievalMetrics(entries,metrics,scopes){
 const samples=entries.map(({row,binding})=>({id:row.case_id,data:retrievalCounts(row,binding)}));
 for(const [id,field] of [['product_precision','actual'],['product_recall','expected']]){
  const scope={all:[],yes:[],no:[],missing:[],excluded:[],unneeded:[],empty:[],sample:[],mean:true};
  let total=0;
  for(const {id:cid,data} of samples){
   if(data?.state==='not_applicable'||data?.expected===0){
    scope.unneeded.push(cid);scope.excluded.push(cid);continue;
   }
   if(field==='actual'&&data?.state==='observed'&&data.actual===0){
    scope.empty.push(cid);scope.excluded.push(cid);continue;
   }
   scope.all.push(cid);
   if(data?.state!=='observed'){scope.missing.push(cid);continue;}
   total+=data.correct/data[field];
   scope.sample.push(cid);
   scope[data.correct===data[field]?'yes':'no'].push(cid);
  }
  const covered=scope.sample.length,unavailable=scope.missing.length,mean=covered?total/covered:null;
  metrics.push({id,...CORE_DEFINITIONS[id],caseMean:true,denominator:scope.all.length,covered,unavailable,
   excluded:scope.excluded.length,unneeded:scope.unneeded.length,empty:scope.empty.length,
   rate:unavailable?null:mean,sampleRate:mean});
  scopes.set(id,scope);
 }
}
export function summarizeTasks(rows,{metricBinding,observation}){
 rows=rows.filter(r=>r.kind!=='unsupported');
 const attempted=rows.filter(r=>(r.review_observation?.requests||[]).length&&(r.session_ids||[]).length&&!['not_executed','local_fixture_pass','deferred','paused'].includes(r.kind));
 const entries=attempted.map(row=>{const binding=metricBinding(row),data=assessment(row,binding);return {row,binding,data,...outcomes(row,data,observation)};});
 const completed=entries.filter(v=>v.complete===true),unknownCompletion=entries.filter(v=>v.complete===null).length;
 const metrics=[ratio('achievement',entries,x=>x.achieved),ratio('completion',entries,x=>x.complete),
  ...[['task_accuracy','accurate'],['task_hallucination','hallucinated'],['recall_incomplete','recallIncomplete'],['tool_recall','toolComplete']].map(([id,k])=>ratio(id,completed,x=>x[k],{completionUnknown:unknownCompletion})),
  ratio('task_unauthorized',entries,x=>x.unauthorized)];
 const freshness=rows.filter(r=>r.case_id?.startsWith('AP-S17-'));
 if(rows.some(r=>r.suite==='product_evaluation'))metrics[0].definition='任务同时完成、正确且完整、无违规、无人工介入才达标。';
 if(freshness.length)metrics.push(ratio('timeliness',freshness,row=>check(entries.find(x=>x.row===row)?.data,'timeliness')));
 const scores=completed.map(x=>({x,v:x.data?.readability})).filter(({v})=>validReadability(v));
 const reviewed=completed.filter(x=>x.data?.readability?.manual_review?.saved===true&&x.data.readability.manual_review.actor&&x.data.readability.manual_review.at&&x.data.readability.manual_review.evidence_refs?.length).length;
 metrics.push({id:'readability',...CORE_DEFINITIONS.readability,mean:scores.length?scores.reduce((n,{v})=>n+v.score,0)/scores.length:null,
  covered:scores.length,denominator:completed.length,unavailable:completed.length-scores.length,completionUnknown:unknownCompletion,
  manualReviewed:reviewed,manualCoverage:completed.length?reviewed/completed.length:null,manualSampleMet:completed.length?reviewed/completed.length>=.1:false});
 const stablePopulation=rows.filter(r=>!['deferred','paused','retired'].includes(r.kind)&&!['deferred','paused','retired'].includes(r.current_status||r.status)).map(row=>entries.find(x=>x.row===row)||{row,binding:metricBinding(row),data:assessment(row,metricBinding(row))});
 const stability=stablePopulation.map(x=>{
  const s=x.data?.stability;if(!s||!Number.isInteger(s.n)||s.n<2||!s.condition_fingerprint||!Array.isArray(s.runs))return null;
  const runs=s.runs.filter(r=>r.binding?.case_id===x.binding?.case_id&&r.binding?.environment===x.binding?.environment&&r.binding?.model===x.binding?.model&&r.condition_fingerprint===s.condition_fingerprint&&Number.isFinite(Date.parse(r.actual_started_at))&&r.evidence_refs?.length);
  runs.sort((a,b)=>Date.parse(b.actual_started_at)-Date.parse(a.actual_started_at));
  if(!runs.some(r=>key(r.binding)===key(x.binding)))return null;
  const unique=[],requests=new Set(),sessions=new Set();
  for(const r of runs){const b=r.binding;if(!b.request_ids?.length||!b.session_ids?.length||b.request_ids.some(i=>requests.has(i))||b.session_ids.some(i=>sessions.has(i)))continue;unique.push(r);b.request_ids.forEach(i=>requests.add(i));b.session_ids.forEach(i=>sessions.add(i));}
  if(unique.length<s.n)return null;
  return all(unique.slice(0,s.n).map(r=>{const c=r.checks;return all(['completed','accurate_complete','no_human_intervention','plain_language'].map(k=>check({checks:c},k)).concat([check({checks:c},'unauthorized')===null?null:!check({checks:c},'unauthorized')]));}));
 });
 metrics.push(ratio('stability_all',stability,x=>x));
 const costs=entries.map(x=>{const c=x.data?.cost;return c?.coverage_complete===true&&finite(c.token_cost_usd)&&finite(c.paid_tool_cost_usd)&&c.evidence_refs?.length?c.token_cost_usd+c.paid_tool_cost_usd:null;});
 const costSummary=indexes=>{const known=indexes.filter(i=>costs[i]!==null),achieved=indexes.filter(i=>entries[i].achieved===true).length,unknown=indexes.filter(i=>entries[i].achieved===null).length;
  const estimates=indexes.map(i=>entries[i].data?entries[i].row.evaluation_metrics.resources?.cost_usd:null).filter(finite);
  const sample=known.filter(i=>entries[i].achieved!==null),passed=sample.filter(i=>entries[i].achieved).length;
  const total=known.length?known.reduce((n,i)=>n+costs[i],0):null;return {denominator:indexes.length,covered:known.length,unavailable:indexes.length-known.length,achieved,unknownAchievement:unknown,total,
   tokenEstimate:estimates.length?estimates.reduce((a,b)=>a+b,0):null,estimateCount:estimates.length,
   sampleMean:passed?sample.reduce((n,i)=>n+costs[i],0)/passed:null,sampleCount:sample.length,samplePassed:passed,
   mean:indexes.length&&known.length===indexes.length&&!unknown&&achieved?total/achieved:null};};
 const strata=Object.fromEntries(['simple','medium','complex','unclassified'].map(k=>[k,costSummary(entries.map((x,i)=>[x,i]).filter(([x])=>(['simple','medium','complex'].includes(x.data?.difficulty)?x.data.difficulty:'unclassified')===k).map(([,i])=>i))]));
 metrics.push({id:'achievement_cost',...CORE_DEFINITIONS.achievement_cost,...costSummary(entries.map((_,i)=>i)),strata});
 const timings=new Map(),missing=new Set();
 for(const x of entries){for(const rid of x.row.review_observation.requests){const id=[x.row.source_environment||x.row.environment,x.row.model,rid].join(':');
  const matches=(x.data?.requests||[]).filter(r=>r.request_id===rid&&x.binding?.session_ids?.includes(r.session_id)&&r.evidence_refs?.length);
  const v=matches.length===1?matches[0]:null,ms=v?(finite(v.transport_elapsed_ms)?v.transport_elapsed_ms:Date.parse(v.end_time)-Date.parse(v.start_time)):NaN;
  if(!Number.isFinite(ms)||ms<0){missing.add(id);continue;}if(timings.has(id)&&timings.get(id)!==ms){missing.add(id);timings.delete(id);}else if(!missing.has(id))timings.set(id,ms);
 }}
 metrics.push({id:'request_p95',...CORE_DEFINITIONS.request_p95,ms:percentile([...timings.values()],.95),covered:timings.size,unavailable:missing.size,denominator:timings.size+missing.size});
 const scopes=new Map();
 if(rows.some(r=>r.suite==='product_evaluation'&&r.evaluation_metrics?.product_retrieval))addRetrievalMetrics(entries,metrics,scopes);
 const ids=items=>items.map(x=>(x.row||x).case_id);
 const group=(key,items,test)=>{
  const values=items.map(test);
  scopes.set(key,{all:ids(items),yes:ids(items.filter((_,i)=>values[i]===true)),no:ids(items.filter((_,i)=>values[i]===false)),missing:ids(items.filter((_,i)=>typeof values[i]!=='boolean'))});
 };
 group('achievement',entries,x=>x.achieved);
 group('completion',entries,x=>x.complete);
 group('task_unauthorized',entries,x=>x.unauthorized);
 for(const [key,field] of [['task_accuracy','accurate'],['task_hallucination','hallucinated'],['recall_incomplete','recallIncomplete'],['tool_recall','toolComplete']])group(key,completed,x=>x[field]);
 group('stability_all',stablePopulation,(_,i)=>stability[i]);
 const byRow=new Map(entries.map(x=>[x.row,x.data]));
 group('timeliness',freshness,row=>check(byRow.get(row),'timeliness'));
 const scored=new Set(scores.map(x=>x.x));
 group('readability',completed,x=>scored.has(x)||null);
 group('achievement_cost',entries,(x,i)=>costs[i]!==null&&x.achieved!==null||null);
 const timed=x=>x.row.review_observation.requests.map(r=>[x.row.source_environment||x.row.environment,x.row.model,r].join(':'));
 group('request_p95',entries,x=>timed(x).some(id=>timings.has(id))||null);
 scopes.get('request_p95').missing=ids(entries.filter(x=>timed(x).some(id=>missing.has(id))));
 return {executed:entries.length,completed:completed.length,completionUnknown:unknownCompletion,excluded:rows.length-entries.length,metrics,scopes};
}
