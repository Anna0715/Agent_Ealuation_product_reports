/* Inline entry points reuse the original authenticated review form and audit. */
(() => {
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const labels={pass:'通过',fail:'失败',skip:'待复核',pending_qa:'待 QA 复核',pending_fix:'待修复',deferred:'延期',reset:'恢复原判'};
  const params=new URLSearchParams(location.search);
  const controlsUrl=new URL(document.currentScript?.src||'./review-controls.js',location.href);
  const embedded=window.parent!==window&&['login','edit'].includes(params.get('inline_review'));
  const select=(row,{disabled=false,title='选择结果后填写理由并提交复核'}={})=>{
    const values={...labels,skip:row.kind==='not_executed'?'未执行':row.kind==='timeout'?'超时':row.kind==='local_fixture_pass'?'本地回放':labels.skip};
    return `<select class="rb-review-status rb-status ${window.AgentTestBrowser.group(row)}" data-inline-review-status="${esc(row.case_id)}" aria-label="复核结果" title="${esc(title)}" ${disabled?'disabled':''}>${Object.entries(values).map(([value,label])=>`<option value="${value}" ${value===row.status?'selected':''}>${label}</option>`).join('')}</select>`;
  };
  class DialogHost {
    constructor({onSaved=()=>{},onAuth=()=>{}}={}){
      this.onSaved=onSaved;this.onAuth=onAuth;this.frames=new Map();
      this.dialog=document.createElement('dialog');this.dialog.className='inline-review-host';this.dialog.setAttribute('aria-labelledby','inline-review-title');
      this.dialog.innerHTML='<header class="inline-review-heading"><h2 id="inline-review-title">复核登录</h2><button type="button" aria-label="关闭复核窗口">×</button></header><div class="inline-review-frames"></div>';
      document.body.appendChild(this.dialog);this.closeButton=this.dialog.querySelector('button');
      this.closeButton.onclick=()=>this.dialog.close();this.dialog.addEventListener('cancel',e=>{if(this.saving)e.preventDefault();});
      window.addEventListener('message',event=>{
        const active=this.active,data=event.data;
        if(!active||event.origin!==location.origin||event.source!==active.frame.contentWindow||data?.type!=='agent-review:embedded'||data.report_id!==active.reportId||data.source_digest!==active.digest)return;
        if(active.pendingEdit){
          if(!this.dialog.open)return;
          if(data.action==='state'&&data.authenticated===true&&data.role==='reviewer'){
            const next=active.pendingEdit;
            active.pendingEdit=null;
            this.onAuth(data);
            this.open(next);
            return;
          }
          // A viewer stays on the account screen. Login never submits a verdict.
          if(data.action==='login-complete'||data.action==='saved')return;
        }
        if(data.action==='layout'&&active.mode==='edit'&&Number.isFinite(data.height)&&data.height>=100&&data.height<=20000){
          active.height=Math.ceil(data.height+this.dialog.querySelector('.inline-review-heading').getBoundingClientRect().height+2);
          this.dialog.style.height=active.height+'px';return;
        }
        if(data.action==='busy'){this.saving=data.busy===true;this.closeButton.disabled=this.saving;return;}
        if(data.action==='state')this.onAuth(data);
        if(data.action==='saved'){
          if(data.case_id!==active.caseId||!Number.isSafeInteger(data.revision)||data.revision<1)return;
          this.dialog.close();this.onSaved(data);
          let notice=document.querySelector('.inline-review-notice');if(!notice){notice=document.createElement('p');notice.className='inline-review-notice';notice.setAttribute('role','status');document.body.appendChild(notice);}
          notice.textContent='复核已提交，正在同步用例结果。';notice.hidden=false;clearTimeout(this.noticeTimer);this.noticeTimer=setTimeout(()=>notice.hidden=true,6000);
        }
        else if(data.action==='close'||data.action==='login-complete') {this.dialog.close();this.onAuth(data);}
      });
    }
    open({url,reportId,digest,caseId='',status='',mode='login',loginFirst=false}){
      const address=new URL(url,location.href);
      const product=location.pathname.startsWith('/Agent_Ealuation_product_reports/');
      const validPath=product
        ? /^\/Agent_Ealuation_product_reports\/reports\/test\/product-[a-z0-9]+(?:-[a-z0-9]+)*\/cloud-review\/current\/$/.test(address.pathname)
        : /^\/Agent_Ealuation_tests_reports\/reports\/(test|pre)\/review-[a-f0-9]{24}\/cloud-review\/current\/$/.test(address.pathname);
      if(address.origin!==location.origin||!validPath||!/^review-[a-f0-9]{24}$/.test(reportId))throw Error('复核页面来源无效');
      const pendingEdit=mode==='edit'&&loginFirst?{url,reportId,digest,caseId,status,mode}:null;
      if(pendingEdit)mode='login';
      address.search='';address.searchParams.set('inline_review',mode);address.searchParams.set('view','reviews');
      if(mode==='edit')address.searchParams.set('review_digest',digest);
      if(caseId){address.searchParams.set('review_case',caseId);address.searchParams.set('review_status',status);}
      let frameAddress=address;
      if(mode==='login'){
        frameAddress=new URL('./review-login.html',controlsUrl);frameAddress.search=controlsUrl.search;
        frameAddress.searchParams.set('report_id',reportId);frameAddress.searchParams.set('source_digest',digest);
        frameAddress.searchParams.set('assets',address.pathname);
      }
      const key=reportId+':'+digest+':'+caseId+':'+mode;
      for(const entry of this.frames.values())entry.frame.hidden=true;
      let entry=this.frames.get(key);
      // Recheck access on each login and never reuse a cancelled selection.
      if(mode==='login'){
        for(const [k,item] of this.frames)if(item.mode==='login'){item.frame.remove();this.frames.delete(k);}
        entry=null;
      }
      if(!entry){const frame=document.createElement('iframe');frame.title=mode==='login'?'复核登录':'提交用例复核';frame.className='inline-review-frame';frame.src=frameAddress.href;frame.referrerPolicy='no-referrer';entry={frame,reportId,digest,caseId,mode};this.frames.set(key,entry);this.dialog.querySelector('.inline-review-frames').appendChild(frame);}
      entry.pendingEdit=pendingEdit;
      this.active=entry;entry.frame.hidden=false;this.saving=false;this.closeButton.disabled=false;
      this.dialog.dataset.mode=mode;this.dialog.style.height=entry.height?entry.height+'px':'';
      this.dialog.querySelector('h2').textContent=mode==='login'?'复核登录与账号':'提交用例复核';
      if(!this.dialog.open)this.dialog.showModal();
      entry.frame.contentWindow.postMessage({type:'agent-review:open',status},location.origin);
    }
  }
  if(embedded){
    document.body.classList.add('inline-review-embedded');
    const form=document.getElementById('edit-form'),actions=form.querySelector('.dialog-actions');
    const scroll=document.createElement('div'),fields=document.createElement('div');
    scroll.className='inline-review-scroll';fields.className='inline-review-fields';
    for(const child of [...form.children])if(child!==actions)fields.appendChild(child);
    scroll.appendChild(fields);form.prepend(scroll);
    let last=null,requested=params.get('review_status'),pending=params.get('inline_review')==='edit',submitted=false;
    const caseId=params.get('review_case');
    const send=(action,extra={})=>{if(last?.base)window.parent.postMessage({type:'agent-review:embedded',action,report_id:last.base.identity.report_id,source_digest:last.base.identity.source_digest,...extra},location.origin);};
    const layout=()=>requestAnimationFrame(()=>{
      const dialog=document.getElementById('edit-dialog');
      if(!dialog.open)return;
      const style=getComputedStyle(scroll);
      send('layout',{height:Math.ceil(fields.getBoundingClientRect().height+parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)+actions.getBoundingClientRect().height)});
    });
    const sizing=new ResizeObserver(layout);sizing.observe(fields);sizing.observe(actions);
    const open=()=>{
      if(!pending||!last?.writable)return;
      const proposed=Object.hasOwn(labels,requested)?requested:last.rows.find(r=>r.case_id===caseId)?.status;
      if(document.getElementById('edit-dialog').open){
        // Closing the host retains the form and its reason; a new explicit choice wins.
        const status=document.getElementById('edit-status');
        if(status.disabled||!Object.hasOwn(labels,proposed))return;
        pending=false;status.value=proposed;status.dispatchEvent(new Event('change',{bubbles:true}));layout();return;
      }
      if(last.openEdit && last.rows.some(row=>row.case_id===caseId)){
        pending=false;last.openEdit(caseId,proposed);layout();return;
      }
      const select=[...document.querySelectorAll('[data-case-status-select]')].find(s=>s.dataset.caseStatusSelect===caseId);
      if(!select||select.disabled)return;
      pending=false;select.value=proposed;
      select.dispatchEvent(new Event('change',{bubbles:true}));
      layout();
    };
    document.addEventListener('submit',event=>{if(event.target.id==='login-form')submitted=true;},true);
    document.addEventListener('agent-report:rendered',event=>{
      last=event.detail;
      setTimeout(()=>{
        send('state',{authenticated:!!last.state,role:last.state?.current_actor.role||null});
        if(last.state&&submitted){submitted=false;if(params.get('inline_review')==='login')send('login-complete');}
        open();
      },0);
    });
    document.addEventListener('agent-review:saved',event=>send('saved',{case_id:event.detail.case_id,revision:event.detail.revision}));
    document.addEventListener('agent-review:busy',event=>{send('busy',{busy:event.detail.busy});if(!event.detail.busy)setTimeout(open,0);});
    document.getElementById('edit-dialog')?.addEventListener('close',()=>setTimeout(()=>send('close'),0));
    window.addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==window.parent||event.data?.type!=='agent-review:open')return;requested=event.data.status;pending=params.get('inline_review')==='edit';open();});
  }
  window.AgentReviewControls={select,DialogHost,embedded};
})();
