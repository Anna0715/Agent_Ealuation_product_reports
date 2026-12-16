export function resolveReportHeading(metadata={},documentTitle='',panel='',pathname=''){
 const identity=metadata.report_identity;
 if(identity?.family==='product_evaluation')return {family:'product_evaluation',title:'AI助手产品评测报告'};
 if(!identity&&pathname.startsWith('/Agent_Ealuation_product_reports/'))return {family:'product_evaluation',title:'AI助手产品评测报告'};
 if(['requirements','regression'].includes(identity?.family))return {
  family:identity.family,
  title:`${identity.test_version||''}${identity.product_name||'AI助手'}${identity.family==='regression'?'回归':'需求'}测试报告`
 };
 // Historical snapshots retain their recorded title rather than being reclassified by URL.
 const legacy=panel==='agent'&&documentTitle.match(/^(.*?)AI助手(回归|需求)测试报告$/);
 if(legacy)return {family:legacy[2]==='回归'?'regression':'requirements',title:legacy[0]};
 const family=pathname.includes('/regression/')?'regression':'requirements';
 return {family,title:`AI助手${family==='regression'?'回归':'需求'}测试报告`};
}

export function installReportHeading({metadata,panel}){
 const resolved=resolveReportHeading(metadata,document.title,panel,location.pathname);
 const heading=document.createElement('h1');
 heading.className='report-family-heading';heading.dataset.reportFamilyTitle=resolved.family;
 heading.textContent=resolved.title;document.body.dataset.reportFamily=resolved.family;
 return {mount(){
  const left=document.querySelector('#agent-model-result-browser .rb-left');
  const graphs=document.querySelector('#agent-evaluation-graphs');
  const metadata=document.querySelector('[data-report-status-metadata]');
  if(document.body.classList.contains('agent-model-report')&&left){
   if(left.firstElementChild!==heading)left.prepend(heading);
  }else if(document.body.classList.contains('agent-evaluation-charts')&&graphs){
   if(graphs.previousElementSibling!==heading)graphs.before(heading);
  }else if(metadata){
   if(metadata.previousElementSibling!==heading)metadata.before(heading);
  }
 }};
}
