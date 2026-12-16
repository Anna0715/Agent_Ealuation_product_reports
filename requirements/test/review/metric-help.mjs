const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const definitionsURL=new URL('./metric-definitions.mjs',import.meta.url);definitionsURL.search=new URL(import.meta.url).search;
const {METRIC_DEFINITIONS,metricHelpText}=await import(definitionsURL);
export const METRIC_HELP=Object.fromEntries(Object.keys(METRIC_DEFINITIONS).map(k=>[k,metricHelpText(k)]));
export function metricLabel(key,label){
 if(!METRIC_HELP[key])throw Error('Missing metric explanation: '+key);
 return `<span class="eg-metric-label">${esc(label)}<button type="button" class="eg-info" data-metric-help="${esc(key)}" aria-label="${esc(label)}的说明">!</button></span>`;
}
export function describeMetricLabels(html){
 for(const [key,label]of [['overall','评测通过率'],['included','计入统计'],['passed','通过'],['failed','失败 / 待修复'],['latency_mean','平均完整耗时'],['latency_p50','P50 完整耗时'],['latency_p95','P95 完整耗时'],['ttft','平均首字延迟'],['timeout','超时率'],['input_tokens','输入 Token 总计'],['output_tokens','输出 Token 总计'],['average_cost','平均单次用例成本'],['success_cost','每成功任务成本（旧口径）']]){
  html=html.replaceAll(`<span>${label}</span>`,metricLabel(key,label)).replaceAll(`<span>${label}<b>`,`<span>${metricLabel(key,label)}<b>`);
 }
 return html;
}
export function installMetricHelp(root){
 let tooltip=null,active=null;
 const hide=()=>{if(tooltip)tooltip.hidden=true;active?.removeAttribute('aria-describedby');active=null;};
 const show=button=>{
  if(!button)return;
  if(!tooltip){tooltip=document.createElement('div');tooltip.id='agent-metric-help';tooltip.className='eg-tooltip';tooltip.setAttribute('role','tooltip');tooltip.hidden=true;document.body.append(tooltip);}
  active?.removeAttribute('aria-describedby');active=button;button.setAttribute('aria-describedby',tooltip.id);
  tooltip.textContent=METRIC_HELP[button.dataset.metricHelp];tooltip.hidden=false;
  const b=button.getBoundingClientRect(),width=tooltip.getBoundingClientRect().width,height=tooltip.getBoundingClientRect().height;
  tooltip.style.left=Math.max(10,Math.min(innerWidth-width-10,b.right-16))+'px';tooltip.style.top=(b.bottom+8+height<innerHeight?b.bottom+8:Math.max(10,b.top-height-8))+'px';
 };
 root.addEventListener('pointerover',e=>show(e.target.closest('[data-metric-help]')));
 root.addEventListener('pointerout',e=>{if(e.target.closest('[data-metric-help]')&&!e.relatedTarget?.closest?.('[data-metric-help]'))hide();});
 root.addEventListener('focusin',e=>show(e.target.closest('[data-metric-help]')));root.addEventListener('focusout',hide);
 root.addEventListener('pointerdown',e=>{if(e.target.closest('[data-metric-help]'))e.preventDefault();});
 addEventListener('scroll',hide,true);addEventListener('resize',hide);addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
 new MutationObserver(()=>{if(active&&!active.isConnected)hide();}).observe(root,{childList:true,subtree:true});
}
