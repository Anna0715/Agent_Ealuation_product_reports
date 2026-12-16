const reportSiteBase=new URL('../../../',import.meta.url).pathname;
const environment=document.body.dataset.reportEnvironment||'test';
const previous=document.body.dataset.reportVersion==='previous';
const response=await fetch(`${reportSiteBase}requirements/${environment}/report-versions.json`,{cache:'no-store'}).catch(()=>null);
const registry=response?.ok?await response.json():null;
const link=document.createElement('a');link.dataset.reportVersionSwitch='';link.textContent=previous?'最新版本':'上一版本';
export function mountVersionSwitch(navigation){
 const target=previous?registry?.current:registry?.previous;
 if(target){const url=new URL(target.path,location.origin);url.search=location.search;url.hash='#charts';if(link.href!==url.href)link.href=url.href;link.removeAttribute('aria-disabled');link.title=previous?'切换到最新报告':'切换到上一份报告数据';}
 else{link.removeAttribute('href');link.setAttribute('aria-disabled','true');link.title='还没有上一版本报告';}
 if(link.parentElement!==navigation)navigation.append(link);
}
