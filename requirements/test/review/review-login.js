/* Authentication only: reuse the shared session and existing report ACL RPC.
 * No report evidence download, review writes or alternative authorization path. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
  const reportId=params.get('report_id'),digest=params.get('source_digest');
  let auth=null,busy=false,identity=null;
  const message=(text,error=false)=>{$('status-message').textContent=text;$('status-message').classList.toggle('error',error);};
  const send=(action,extra={})=>{if(window.parent!==window)window.parent.postMessage({type:'agent-review:embedded',action,report_id:reportId,source_digest:digest,...extra},location.origin);};
  const setBusy=value=>{busy=value;$('login-submit').disabled=value||!auth;$('logout').disabled=value;$('login-retry').disabled=value;send('busy',{busy:value});};
  const showLogin=()=>{$('login-panel').hidden=false;$('account-panel').hidden=true;};
  async function verifyAccess(){
    const value=await auth.request('/rest/v1/rpc/ai_review_snapshot',{p_report_id:reportId,p_source_digest:digest});
    if(value?.schema!=='ai_assistant.cloud_review.v1'||value.identity?.report_id!==reportId||value.identity?.source_digest!==digest||value.identity?.environment!==identity.environment||value.current_actor?.id!==auth.userId||!['reviewer','viewer'].includes(value.current_actor.role)||typeof value.current_actor.name!=='string'||!Number.isSafeInteger(value.revision)||value.revision<0)throw Error('云端报告或账号身份不匹配，请重新登录。');
    if(identity.run_id&&value.identity.run_id!==identity.run_id)throw Error('产品评测批次不匹配，请从报告重新打开。');
    $('login-panel').hidden=true;$('account-panel').hidden=false;
    $('actor-label').textContent=value.current_actor.name;
    $('role-label').textContent=value.current_actor.role==='reviewer'?'复核员：可提交本报告的用例复核。':'只读账号：可查看本报告，不能提交修改。';
    message('已验证本报告的账号权限。');send('state',{authenticated:true,role:value.current_actor.role});
    return value;
  }
  async function initialize(){
    setBusy(true);$('login-retry').hidden=true;
    try{
      const address=new URL(params.get('assets')||'',location.href);
      const product=location.pathname.startsWith('/Agent_Ealuation_product_reports/');
      const match=product
        ? address.pathname.match(/^\/Agent_Ealuation_product_reports\/reports\/(test)\/(product-[a-z0-9]+(?:-[a-z0-9]+)*)\/cloud-review\/current\/$/)
        : address.pathname.match(/^\/Agent_Ealuation_tests_reports\/reports\/(test|pre)\/(review-[a-f0-9]{24})\/cloud-review\/current\/$/);
      if(address.origin!==location.origin||address.search||address.hash||!match||!/^review-[a-f0-9]{24}$/.test(reportId)||(!product&&match[2]!==reportId)||!/^[a-f0-9]{64}$/.test(digest||''))throw Error('复核页面来源无效，请从报告重新打开。');
      identity={environment:match[1],run_id:product?'agent-product-evaluation:'+match[2]:null};document.body.dataset.reportEnvironment=identity.environment;
      const response=await fetch(new URL('config.json',address),{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw Error('无法读取复核连接配置，请重新连接。');
      auth=new window.AIReviewSession(await response.json(),{onInvalidated:text=>{showLogin();message(text||'登录已结束，请重新登录。',true);send('state',{authenticated:false});}});
      if(await auth.restore())await verifyAccess();else{showLogin();message('尚未登录；请使用已获本报告授权的账号。');}
    }catch(error){showLogin();message(error.name==='TimeoutError'?'复核连接超时，请重新连接。':error.message,true);$('login-retry').hidden=false;}
    finally{setBusy(false);}
  }
  $('login-form').onsubmit=async event=>{
    event.preventDefault();if(busy||!auth)return;
    const email=$('login-email').value.trim(),password=$('login-password').value;$('login-password').value='';
    setBusy(true);message('正在登录并验证本报告权限…');
    try{await auth.login(email,password);await verifyAccess();send('login-complete');}
    catch(error){showLogin();message(error.message,true);}
    finally{setBusy(false);}
  };
  $('logout').onclick=async()=>{
    if(busy||!auth)return;setBusy(true);
    try{await auth.logout();showLogin();message('已退出登录。');send('state',{authenticated:false});}
    catch(error){message(error.message,true);}finally{setBusy(false);}
  };
  $('login-retry').onclick=initialize;
  window.addEventListener('message',event=>{if(event.origin===location.origin&&event.source===window.parent&&event.data?.type==='agent-review:open'&&auth&&!busy)initialize();});
  initialize();
})();
