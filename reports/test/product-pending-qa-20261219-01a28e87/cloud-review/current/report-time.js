/* Tokyo report publication time and routes. Execution/review data stay intact. */
(() => {
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
  const shift=(day,n)=>{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
  function bound(value,end=false){
    if(!value)return '';
    if(/^\d{4}-\d{2}-\d{2}$/.test(value))value=(end?shift(value,1):value)+'T00:00';
    if(!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):00$/.test(value))throw Error('请选择精确到整点的日期和时间。');
    const d=new Date(value+':00+09:00');
    if(!Number.isFinite(+d)||new Date(+d+9*3600000).toISOString().slice(0,16)!==value)throw Error('请选择有效日期和时间。');
    return value;
  }
  function range(from,to){const start=bound(from),end=bound(to,true);if(start&&end&&start>=end)throw Error('开始时间必须早于结束时间。');return {from:start,to:end};}
  const presets=days=>days==='all'?{from:'',to:''}:{from:shift(today(),1-Number(days))+'T00:00',to:shift(today(),1)+'T00:00'};
  // An explicit historical/custom range remains intentional, including empty bounds.
  const initialRange=params=>params.has('from')||params.has('to')?range(params.get('from'),params.get('to')):presets('1');
  function matches(report,from,to){
    const value=report.time?.generated_at_tokyo||report.generated_at;
    const at=Date.parse(value);
    if(!Number.isFinite(at)||!/(?:Z|[+-]\d{2}:\d{2})$/.test(value||''))return !from&&!to;
    return (!from||at>=Date.parse(from+':00+09:00'))&&(!to||at<Date.parse(to+':00+09:00'));
  }
  const sort=reports=>[...reports].sort((a,b)=>Date.parse(b.generated_at)-Date.parse(a.generated_at)||b.cases.length-a.cases.length||a.id.localeCompare(b.id));
  const filtered=(reports,from,to,section='')=>sort(reports.filter(r=>matches(r,from,to)&&(!section||r.modules[section])));
  function format(value){
    if(!value||!Number.isFinite(Date.parse(value)))return '时间未采集';
    return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
  }
  const label=(from,to)=>!from&&!to?'全部历史':from&&to&&from.slice(0,10)===to.slice(0,10)?from.replace('T',' ')+'–'+to.slice(11):[from.replace('T',' ')||'最早',to.replace('T',' ')||'最新'].join(' 至 ');
  function validURL(report){
    if(!['test','pre'].includes(report.environment)||!/^review-[a-f0-9]{24}$/.test(report.id||''))return false;
    try{const u=new URL(report.url);return u.origin==='https://anna0715.github.io'&&new RegExp('^/Agent_Ealuation_product_reports/reports/'+report.environment+'/(?:\\d{4}-\\d{2}-\\d{2}/(?:\\d{4}-\\d{4}|time-unknown)/)?'+report.id+'/$').test(u.pathname);}catch{return false;}
  }
  function url(report,selection={}){
    const {review=false,section='',view='cases',caseId='',from='',to=''}=selection;
    if(!validURL(report))throw Error('报告地址与环境不匹配。');
    const result=new URL(report.url+(review?'cloud-review/current/':''));
    result.searchParams.set('view',view);if(section)result.searchParams.set('section',section);
    if(Object.hasOwn(selection,'from'))result.searchParams.set('from',from||'');
    if(Object.hasOwn(selection,'to'))result.searchParams.set('to',to||'');
    if(caseId&&report.cases.some(r=>r.case_id===caseId))result.hash='failure-'+report.environment+'-'+caseId;
    return result.href;
  }
  function canonicalize(){
    if(new URLSearchParams(location.search).has('inline_review'))return;
    const canonical=document.body.dataset.reportCanonicalUrl;
    if(canonical&&location.pathname!==canonical){const u=new URL(location.href);u.pathname=canonical;history.replaceState(null,'',u);}
  }
  function options(reports,current=''){
    return '<option value="">'+(reports.length?'请选择报告批次':'该时间段暂无报告')+'</option>'+reports.map(r=>'<option value="'+esc(r.id)+'" '+(r.id===current?'selected':'')+'>'+esc(format(r.generated_at)+' · '+r.cases.length+' 条用例')+'</option>').join('');
  }
  function popover(trigger,panel,{isOpen,setOpen}){
    panel.classList.add('report-date-popover');
    if(!panel.id)panel.id=trigger.id+'-panel';
    trigger.setAttribute('aria-controls',panel.id);
    let frame=0;
    function position(){
      frame=0;if(!isOpen())return;
      const box=trigger.getBoundingClientRect(),margin=12,gap=8,width=Math.min(600,innerWidth-2*margin);
      const left=Math.max(margin,Math.min(box.right-width,innerWidth-width-margin));
      const below=Math.max(0,innerHeight-box.bottom-gap-margin),above=Math.max(0,box.top-gap-margin);
      const upwards=below<Math.min(panel.scrollHeight,240)&&above>below;
      const available=upwards?above:below;
      panel.style.width=width+'px';panel.style.left=left+'px';panel.style.right='auto';
      panel.style.maxHeight=Math.max(0,available)+'px';
      const height=Math.min(panel.scrollHeight,available);
      panel.style.top=Math.max(margin,upwards?box.top-gap-height:box.bottom+gap)+'px';
    }
    function refresh(){
      trigger.setAttribute('aria-expanded',String(isOpen()));
      if(isOpen()){position();if(!frame)frame=requestAnimationFrame(position);}
    }
    function close(restoreFocus=false){
      if(!isOpen())return;
      setOpen(false);refresh();
      if(restoreFocus)trigger.focus({preventScroll:true});
    }
    const outside=event=>{
      if(isOpen()&&!event.composedPath().includes(trigger)&&!event.composedPath().includes(panel))close();
    };
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('click',outside,true);
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&isOpen()){event.preventDefault();close(true);}
    });
    window.addEventListener('resize',refresh);
    document.addEventListener('scroll',event=>{if(isOpen()&&!panel.contains(event.target))refresh();},true);
    // A click into an embedded evidence frame belongs outside the date picker.
    window.addEventListener('blur',()=>setTimeout(()=>{
      if(document.activeElement?.tagName==='IFRAME'&&!panel.contains(document.activeElement))close();
    },0));
    new ResizeObserver(()=>{if(isOpen()&&!frame)frame=requestAnimationFrame(position);}).observe(panel);
    refresh();return {refresh,close};
  }
  async function mount(parent,{env,context}){
    if(new URLSearchParams(location.search).has('inline_review'))return;
    const control=document.createElement('details');control.id='report-time-filter';control.className='report-time-filter';
    const q=new URLSearchParams(location.search),initial=initialRange(q);
    let automatic=!q.has('from')&&!q.has('to');
    control.innerHTML='<summary id="report-time-toggle"><span class="report-time-wide">'+esc(label(initial.from,initial.to))+'</span><span class="report-time-narrow">时段</span><span aria-hidden="true">⌄</span></summary><div class="report-time-panel"><strong>报告时间 · 东京时间</strong><div class="report-time-inputs"><label>开始时间<input id="report-time-from" type="datetime-local" step="3600"></label><label>结束时间<input id="report-time-to" type="datetime-local" step="3600"></label></div><label class="report-time-batch">该时段报告<select id="report-time-choice"><option>正在读取报告…</option></select></label><p id="report-time-error" role="alert"></p><button type="button" id="report-time-apply">应用并打开报告</button><small>按报告生成时间筛选，包含开始时间，不包含结束时间。</small></div>';
    parent.prepend(control);const $=id=>control.querySelector('#'+id);$('report-time-from').value=initial.from;$('report-time-to').value=initial.to;
    const floating=popover($('report-time-toggle'),control.querySelector('.report-time-panel'),{isOpen:()=>control.open,setOpen:value=>{control.open=value;}});
    let reports=null,pending=null;
    const load=async()=>{
      pending ||= fetch('/Agent_Ealuation_product_reports/data/'+env+'/catalog.json',{credentials:'omit',cache:'no-store'}).then(async response=>{if(!response.ok)throw Error('无法读取该环境的报告，请稍后重试。');const catalog=await response.json();if(catalog.environment!==env||catalog.reports.some(r=>r.environment!==env||!validURL(r)))throw Error('报告环境校验失败。');reports=catalog.reports;return reports;}).catch(error=>{pending=null;throw error;});return pending;
    };
    function update(){
      const current=$('report-time-choice').value||(reports||[]).find(r=>location.pathname.includes('/'+r.id+'/'))?.id||'',selected=range($('report-time-from').value,$('report-time-to').value),choices=filtered(reports||[],selected.from,selected.to,context().section);
      const id=choices.some(r=>r.id===current)?current:choices.length===1?choices[0].id:'';
      $('report-time-choice').innerHTML=options(choices,id);return {choices,selected};
    }
    function refreshDefault(){
      if(!automatic)return;
      const current=presets('1');
      $('report-time-from').value=current.from;$('report-time-to').value=current.to;
      control.querySelector('.report-time-wide').textContent=label(current.from,current.to);
      if(reports)update();
    }
    control.addEventListener('toggle',async()=>{floating.refresh();if(!control.open)return;try{refreshDefault();await load();update();$('report-time-error').textContent='';}catch(error){$('report-time-error').textContent=error.message;}finally{floating.refresh();}});
    window.addEventListener('focus',refreshDefault);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDefault();});
    for(const id of ['report-time-from','report-time-to']){
      $(id).addEventListener('input',()=>{automatic=false;});
      $(id).addEventListener('change',()=>{automatic=false;try{if(reports)update();$('report-time-error').textContent='';}catch(error){$('report-time-error').textContent=error.message;}});
    }
    $('report-time-apply').onclick=async()=>{try{await load();const {choices,selected}=update(),id=$('report-time-choice').value,target=choices.find(r=>r.id===id);if(!target)throw Error(choices.length?'该时间段有多份报告，请选择报告批次。':'该时间段暂无对应报告。');location.assign(url(target,{...context(),...selected}));}catch(error){$('report-time-error').textContent=error.message;}};
  }
  window.AgentReportTime={today,shift,bound,range,presets,initialRange,matches,filtered,format,label,validURL,url,canonicalize,options,popover,mount};
})();
