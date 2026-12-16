/* Presentation only. Recorded answers, identities and review authority stay intact. */
(() => {
  'use strict';
  const cases=new Map(),cardCases=new Map();
  const caseLabel=id=>cases.get(id)?.scenario||cases.get(id)?.title||'查看用例';
  const text=(node,value)=>{if(node&&node.textContent!==value)node.textContent=value;};
  const hidden=node=>{if(node&&!node.hidden)node.hidden=true;};
  const status=value=>({pass:'通过',fail:'失败',skip:'待复核',pending_qa:'待复核',pending_fix:'待修复',deferred:'延期',completed:'已完成',ok:'成功',success:'成功',failed:'失败',error:'失败',unknown:'未记录',missing_result:'未返回结果'})[value]||value;
  const toolName=value=>{
    if(/[\u3400-\u9fff]/.test(value))return value;
    const action=/delete|remove/.test(value)?'删除':/create|add/.test(value)?'创建':/update|edit|modify/.test(value)?'修改':/query|search|get|list|fetch/.test(value)?'查询':'处理';
    for(const [pattern,name]of [[/calendar|event/,'日程'],[/comment/,'评论'],[/custom.?field/,'自定义字段'],[/task/,'任务'],[/project/,'项目'],[/space/,'空间'],[/group|message|chat/,'消息'],[/report/,'汇报'],[/file|attachment/,'附件'],[/memory|preference/,'偏好'],[/automation|schedule/,'自动化任务']])if(pattern.test(value))return action+name;
    return'工具调用';
  };
  const aliases={'CHAT-A':'供应商交付协调会话','CHAT-B':'合同条款讨论会话','CHAT-C':'交付资料收件会话','CHAT-D':'同名接收会话','CHAT-NO-AI':'无AI权限账号的会话','CHAT-BOT':'机器人会话','BOUNDARY-TEXT':'文字消息边界数据','BOUNDARY-MEDIA':'图片与文件边界数据','INVALIDATABLE':'可撤回、删除和编辑的消息','SELECTION-BASELINE':'已有划词支持范围','AI-ANSWER':'本次AI回答','REPORTS':'法务日报、周报和月报','OBJECT-项目':'独立项目数据','OBJECT-任务':'独立任务数据','OBJECT-子任务':'独立子任务数据',M001:'验收说明缺少签章的消息',M002:'交付清单核对消息',M003:'数据保留与删除机制讨论',M004:'周四补齐材料的承诺',M005:'上线前提说明',M006:'提到供应商问题的消息',M007:'分行列出的待确认事项',M008:'中英文交付说明',M009:'含表情的合同附件沟通',M010:'较长的交付协调说明',M011:'陈哲的跟进回复',M012:'林悦的跟进回复'};
  function readable(value){
    let result=String(value??'');
    for(const key of Object.keys(aliases).sort((a,b)=>b.length-a.length))result=result.split(key).join(aliases[key]);
    return result.replace(/\bM(\d{3})\b/g,(_,n)=>`第${Number(n)}条准备消息`).replace(/\b(?:IMG|FILE)(\d{2})\b/g,(_,n)=>`第${Number(n)}份附件`)
      .replace(/Story\s*(\d+)/g,'需求场景 $1').replace(/session\/request\/Trace/g,'提问与执行过程').replace(/session\/request/gi,'本次提问')
      .replace(/\bTrace\b/g,'执行过程').replace(/\bGold\b/g,'预期结果').replace(/JSON\/JSONL/g,'独立执行记录').replace(/唯一消息ID|消息ID/g,'消息来源').replace(/引用ID/g,'引用来源').replace(/对象ID/g,'来源对象')
      .replace(/账号A/g,'提问账号').replace(/账号B/g,'消息作者账号').replace(/账号C/g,'接收账号').replace(/\b([ABC])(?=为)/g,(_,actor)=>({A:'提问账号',B:'消息作者账号',C:'接收账号'})[actor])
      .replace(/hover/gi,'悬停').replace(/同身份业务 API|同身份API|认证业务API/g,'同一账号的业务回读');
  }
  function prepareEvidence(){
    for(const evidence of document.querySelectorAll('.ui-api-response-evidence')){
      if(!evidence.dataset.disclosureReady){evidence.open=false;evidence.dataset.disclosureReady='true';}
      for(const pre of evidence.querySelectorAll('.ui-api-response > pre,.ui-api-response-json > pre')){
        if(pre.dataset.jsonReady)continue;
        const original=pre.textContent;
        let formatted;
        try{formatted=JSON.stringify(JSON.parse(original),null,2);}catch{formatted=null;}
        let detail=pre.closest('.ui-api-response-json');
        if(!detail){
          detail=document.createElement('details');detail.className='ui-api-response-json';
          const summary=document.createElement('summary');summary.textContent=formatted===null?'接口响应（原文）':'接口响应（JSON）';
          detail.appendChild(summary);pre.before(detail);detail.appendChild(pre);
        }
        const code=document.createElement('code');if(formatted!==null)code.className='language-json';
        code.textContent=formatted??original;pre.replaceChildren(code);pre.dataset.jsonReady='true';
      }
      for(const detail of evidence.querySelectorAll('.ui-api-response-json,.ui-api-curl')){
        const summary=detail.querySelector(':scope > summary');if(!summary)continue;
        if(!summary.querySelector('.ui-api-response-copy')){
          const button=document.createElement('button');button.type='button';button.className='ui-api-response-copy';
          button.setAttribute('aria-label',detail.matches('.ui-api-curl')?'复制完整 curl 命令':detail.closest('[data-message-sdk-evidence]')?'复制完整 SDK 核验记录':'复制完整接口响应');button.textContent='复制';summary.appendChild(button);
        }
        if(!summary.querySelector('.ui-api-copy-status')){
          const status=document.createElement('span');status.className='ui-api-copy-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');summary.appendChild(status);
        }
      }
    }
    for(const detail of document.querySelectorAll('.ui-execution-evidence details')){
      const links=[...detail.querySelectorAll(':scope > figure > a[href]')];
      if(!links.length)continue;
      const group=document.createElement('div');group.className='ui-screenshot-links';
      for(const old of links){
        const link=document.createElement('a');link.href=old.href;link.dataset.screenshotPreview='';link.setAttribute('aria-haspopup','dialog');
        link.textContent='查看截图 · '+(old.querySelector('img')?.alt||old.parentElement.querySelector('figcaption')?.textContent||'UI执行截图');
        group.appendChild(link);
      }
      detail.replaceWith(group);
    }
  }
  async function copyResponse(button){
    if(button.disabled)return;
    const detail=button.closest('.ui-api-response-json,.ui-api-curl'),pre=detail?.querySelector(':scope > pre');if(!pre)return;
    const value=pre.textContent,feedback=detail.querySelector('.ui-api-copy-status');
    const label=detail.matches('.ui-api-curl')?'curl 命令':detail.closest('[data-message-sdk-evidence]')?'SDK 核验记录':'接口响应';button.copyFeedbackToken={};
    const show=(label,state,message)=>{button.textContent=label;button.dataset.copyState=state;if(feedback)feedback.textContent=message;};
    button.disabled=true;
    let copied=false;
    try{await navigator.clipboard.writeText(value);copied=true;}catch{
      const focused=document.activeElement,selection=window.getSelection(),ranges=selection?[...Array(selection.rangeCount)].map((_,i)=>selection.getRangeAt(i).cloneRange()):[];
      const input=document.createElement('textarea');input.value=value;input.setAttribute('readonly','');input.style.cssText='position:fixed;left:-9999px;top:0';document.body.appendChild(input);
      try{input.select();copied=document.execCommand('copy');}catch{/* Show a visible failure when browser copying is unavailable. */}
      finally{input.remove();if(focused instanceof HTMLElement)focused.focus({preventScroll:true});if(selection){selection.removeAllRanges();for(const range of ranges)selection.addRange(range);}}
    }
    button.disabled=false;
    show(copied?'已复制':'复制失败',copied?'success':'error',copied?'完整'+label+'已复制':'复制失败，请手动选中内容复制。');
    if(copied){const token={};button.copyFeedbackToken=token;setTimeout(()=>{if(button.copyFeedbackToken===token)show('复制','','');},2000);}
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('.ui-api-response-copy');if(!button)return;
    event.preventDefault();event.stopPropagation();copyResponse(button);
  });
  let screenshotDialog=null;
  function previewScreenshot(value,label='UI执行截图'){
    let url;try{url=new URL(value,location.href);}catch{return false;}
    if(url.origin!==location.origin||!/^\/Agent_Ealuation_tests_reports\/reports\/(?:test|pre)\/review-[a-f0-9]{24}\/ui-evidence\/[A-Za-z0-9_-]+\.png$/.test(url.pathname))return false;
    // Evidence is also embedded in the report center; its preview belongs to the outer viewport.
    try{if(window.top!==window&&window.top.location.origin===location.origin&&window.top.AgentBusinessView?.previewScreenshot)return window.top.AgentBusinessView.previewScreenshot(url.href,label);}catch{/* Use this page when it has no same-origin report host. */}
    if(!screenshotDialog){
      screenshotDialog=document.createElement('dialog');screenshotDialog.className='agent-screenshot-dialog';screenshotDialog.setAttribute('aria-label','截图预览');
      screenshotDialog.innerHTML='<header><strong>截图预览</strong><button type="button" aria-label="关闭截图预览">×</button></header><figure><img alt=""><figcaption></figcaption></figure>';
      document.body.appendChild(screenshotDialog);
      screenshotDialog.querySelector('button').onclick=()=>screenshotDialog.close();
      let blank=false;
      const isBlank=target=>target===screenshotDialog||target===screenshotDialog.querySelector('figure');
      screenshotDialog.addEventListener('pointerdown',event=>{blank=isBlank(event.target);});
      screenshotDialog.addEventListener('click',event=>{if(blank&&isBlank(event.target))screenshotDialog.close();blank=false;});
      screenshotDialog.addEventListener('close',()=>screenshotDialog.querySelector('img').removeAttribute('src'));
    }
    const image=screenshotDialog.querySelector('img');image.alt=String(label);image.src=url.href;
    screenshotDialog.querySelector('figcaption').textContent=String(label);
    if(!screenshotDialog.open)screenshotDialog.showModal();
    return true;
  }
  document.addEventListener('click',event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const link=event.target.closest('a[data-screenshot-preview],.ui-execution-evidence a[href]');
    if(link&&previewScreenshot(link.href,link.querySelector('img')?.alt||link.textContent.replace(/^查看截图\s*·\s*/,'')))event.preventDefault();
  });
  function clean(){
    prepareEvidence();
    for(const card of document.querySelectorAll('.failure-card')){
      const row=cardCases.get(card.id),plain=row&&window.AgentTestBrowser?.verdict(row);
      if(!row)continue;
      const design=row.design_review,comparison=card.querySelector('.business-comparison');
      if(design&&comparison&&!comparison.querySelector('.ui-design-review')){
        const section=document.createElement('section');section.className='ui-design-review';
        const title=document.createElement('h4');title.textContent='UI稿核对（沿用当次截图）';section.appendChild(title);
        for(const [label,value]of [['设计和最新要求',design.expected],['当次页面',design.actual],['已纠正的旧说法',design.withdrawn_reasons?.join('；')]]){
          if(!value)continue;const p=document.createElement('p'),b=document.createElement('b');b.textContent=label+'：';p.append(b,document.createTextNode(value));section.appendChild(p);
        }
        for(const source of design.sources||[]){const p=document.createElement('p'),link=document.createElement('a');link.href=source.url;link.textContent=source.label;link.target='_blank';link.rel='noopener';p.appendChild(link);section.appendChild(p);}
        const note=document.createElement('p');note.textContent='本次只重新核对原截图和UI稿，没有重新运行用例；原始判定、执行时间和人工复核记录保留。';section.appendChild(note);comparison.prepend(section);
      }
      if(!plain||plain===row.reason)continue;
      for(const [label,value]of [['缺失或差异：',plain],...(design?[['期望结果：',design.expected],['实际结果：',design.actual]]:[])]){
        const p=[...card.querySelectorAll('.business-comparison > p')].find(p=>p.querySelector('b')?.textContent===label);
        if(p&&p.lastChild?.textContent!==value){const b=document.createElement('b');b.textContent=label;p.replaceChildren(b,document.createTextNode(value));}
      }
    }
    document.querySelectorAll('.failure-card a.back-link[href="#failure-index"]').forEach(link=>link.remove());
    document.querySelectorAll('section').forEach(section=>{const h=section.querySelector(':scope > h2');if(h&&/Model|Prompt|配置指纹|模型版本|模型与提示词/i.test(h.textContent))hidden(section);});
    document.querySelectorAll('#run-label,.id-line,.tool-judgment,[data-source-digest-label]').forEach(hidden);
    document.querySelectorAll('input[placeholder]').forEach(input=>{if(/Case ID|用例 ID|用例ID/.test(input.placeholder))input.placeholder=input.placeholder.replace(/Case ID|用例 ID|用例ID/g,'用例编号');});
    document.querySelectorAll('.case-id-option').forEach(label=>{const input=label.querySelector('input');if(input&&!input.hasAttribute('data-case-number-option'))text(label.querySelector('span'),input.value+' · '+caseLabel(input.value));});
    document.querySelectorAll('[data-case-status-select]').forEach(select=>select.setAttribute('aria-label','更改用例结果'));
    const selection=document.getElementById('case-id-filter-label');if(selection){let value=selection.textContent.replace(/用例\s*ID/g,'用例编号');text(selection,value);}
    const toggle=document.getElementById('case-id-filter-toggle');if(toggle)toggle.title='搜索和多选用例编号';
    const title=document.getElementById('edit-title');if(title&&/^AA-/.test(title.textContent)){const id=title.textContent.split(/\s*[·|]\s*/)[0];text(title,caseLabel(id)+' · 人工复核');}
    document.querySelectorAll('.failure-stats > span').forEach(span=>{const first=span.firstChild;if(first?.nodeType===3&&/Trace|Run|Harness/.test(first.textContent))first.textContent=first.textContent.replace(/Trace|Run|Harness/g,'执行证据');});
    document.querySelectorAll('.tool-duration').forEach(cell=>{const first=cell.firstChild;if(first?.nodeType===3&&first.textContent.includes('Trace'))first.textContent=first.textContent.replace('Trace','记录');});
    document.querySelectorAll('details').forEach(detail=>{if(detail.closest('.ui-api-response-evidence,.ui-execution-evidence')){detail.hidden=false;return;}if(detail.closest('.answer-box')||detail.querySelector('.answer-box,.failure-turn,.tool-timing-table'))return;const summary=detail.querySelector(':scope > summary');if(!summary)return;if(detail.querySelector('pre')||/Prompt|Harness|Skill|Trace|原始.*(?:JSON|数据)|认证.*(?:Run|请求)/i.test(summary.textContent))hidden(detail);});
    document.querySelectorAll('table').forEach(table=>{
      const headers=[...table.querySelectorAll('thead tr:first-child > th')];if(!headers.length)return;
      const technical=/^(?:suite|parentSuite|gate|模型|Model|Prompt|Trace|Harness|Seq|Run|Skill|参数摘要|工具参数|Session|Request|会话ID|请求ID|版本指纹|源码)/i;
      headers.filter(h=>/^(?:Case(?:\s*ID)?|用例\s*ID)$/.test(h.textContent.trim())).forEach(h=>text(h,'用例编号'));
      const hiddenColumns=headers.flatMap((h,i)=>technical.test(h.textContent.trim())?[i]:[]);
      for(const row of table.rows)for(const index of hiddenColumns)if(row.cells[index])hidden(row.cells[index]);
      const scenarioIndex=headers.findIndex(h=>h.textContent.trim()==='场景');
      if(scenarioIndex>=0)for(const row of table.querySelectorAll('tbody tr')){
        const id=row.dataset.caseId||row.dataset.indexCase,record=cases.get(id),cell=row.cells[scenarioIndex];
        if(record&&cell&&!cell.querySelector('a')){const link=document.createElement('a');link.href='#failure-'+(record.source_environment||record.report?.environment||document.body.dataset.reportEnvironment)+'-'+id;link.textContent=record.scenario||record.title||'查看用例';cell.replaceChildren(link);}
      }
      const toolIndex=headers.findIndex(h=>h.textContent.trim()==='工具'),statusIndex=headers.findIndex(h=>h.textContent.trim()==='状态');
      for(const row of table.querySelectorAll('tbody tr')){
        if(toolIndex>=0&&row.cells[toolIndex]){const cell=row.cells[toolIndex];if(!cell.dataset.businessTool){cell.dataset.businessTool='1';text(cell,toolName(cell.textContent.trim()));}}
        if(toolIndex>=0&&statusIndex>=0&&row.cells[statusIndex]){const cell=row.cells[statusIndex];text(cell,status(cell.textContent.trim()));}
      }
    });
    document.querySelectorAll('code').forEach(code=>{if(!code.closest('.answer-box')&&/^(?:cs_|cm_|bar_|req_|review-|[a-f0-9]{24,}|[a-f0-9]{8}-[a-f0-9-]{27,})/i.test(code.textContent.trim()))hidden(code);});
    const config=document.getElementById('config-state');if(config)text(config,config.textContent.replace('Supabase 项目','复核服务'));
    document.querySelectorAll('.eyebrow,.module-eyebrow').forEach(node=>text(node,node.textContent.replace('AGENT EVALUATION','AI助手评测').replace('CASE RESULTS','用例结果').replace('MANUAL REVIEW','人工复核').replace('UI AUTOMATION','界面自动化')));
    document.querySelectorAll('.original-ai-review > p').forEach(p=>{if(/模型|Prompt|Harness|gpt-|openai\/|sub2api\//i.test(p.textContent))hidden(p);});
  }
  let scheduled=false;
  const schedule=()=>{if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;observer.disconnect();clean();observer.observe(document.body,{childList:true,subtree:true,characterData:true});});};
  const observer=new MutationObserver(schedule);
  window.AgentBusinessView={readable,status,previewScreenshot,registerRows:rows=>{for(const row of rows){cases.set(row.case_id,row);cardCases.set('failure-'+(row.source_environment||document.body.dataset.reportEnvironment)+'-'+row.case_id,row);}schedule();},clean:schedule};
  observer.observe(document.body,{childList:true,subtree:true,characterData:true});schedule();
})();
