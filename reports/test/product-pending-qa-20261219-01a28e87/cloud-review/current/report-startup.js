/* Only controls first paint. Never reads or writes report/review data. */
(() => {
  'use strict';
  const root=document.documentElement;
  if(root.dataset.reportStartup!=='pending')return;
  let scheduled=false,blocked=false;
  const fail=message=>{
    if(blocked||root.dataset.reportStartup==='ready')return;
    root.dataset.reportStartup='failed';
    const label=document.querySelector('[data-startup-message]');
    if(label)label.textContent=message||'报告加载失败，请重新加载。';
  };
  const timeout=setTimeout(()=>fail('报告加载时间较长，请重新加载。'),30000);
  document.addEventListener('agent-report:startup-error',event=>{
    clearTimeout(timeout);
    fail(event.detail);
    blocked=true;
  });
  document.addEventListener('agent-report:view-ready',()=>{
    if(scheduled||blocked)return;
    scheduled=true;
    // All layout and case-detail listeners must finish before the first reveal.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(blocked)return;
      if(!document.body.classList.contains('modular-report')){
        scheduled=false;fail('报告界面未能完成加载，请重新加载。');return;
      }
      clearTimeout(timeout);
      root.dataset.reportStartup='ready';
      document.getElementById('report-startup-status')?.remove();
      document.dispatchEvent(new Event('agent-report:ready'));
    }));
  });
  window.addEventListener('error',event=>{
    if(event.target?.tagName==='SCRIPT'||event.target?.tagName==='LINK'||event.error)
      fail('报告页面资源未能加载，请重新加载。');
  },true);
  window.addEventListener('load',()=>{
    if(!document.body.classList.contains('modular-report'))
      fail('报告页面资源未能加载，请重新加载。');
  },{once:true});
})();
