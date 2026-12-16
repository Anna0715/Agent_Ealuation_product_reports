const escape=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const preferred=['自定义字段','修改字段','自定义字段与修改字段','AI数据安全','图片分析','图片写入','删除评论','删除字段','划词问AI','多选消息与转发','消息引用','创建项目任务','任务提醒'];

export class BusinessFilter {
 constructor(root,rows,onChange=()=>{}){
  this.root=root;this.onChange=onChange;this.selected=new Set();
  this.options=[];
  root.className='case-number-filter requirement-business-filter';
  root.innerHTML='<summary aria-label="筛选业务分类（可多选）"><span data-business-label>业务分类：全部</span></summary><div class="case-id-filter-panel"><input type="search" data-business-search aria-label="搜索业务分类" placeholder="搜索业务分类" autocomplete="off"><div class="case-id-filter-actions"><button type="button" data-business-all>全选搜索结果</button><button type="button" data-business-clear>清空已选</button></div><small data-business-count role="status" aria-live="polite"></small><div data-business-options role="group" aria-label="业务分类（可多选）"></div></div>';
  this.search=root.querySelector('[data-business-search]');this.list=root.querySelector('[data-business-options]');
  this.search.oninput=()=>this.render();
  this.list.onchange=e=>{const box=e.target.closest('[data-business-option]');if(!box)return;if(box.checked)this.selected.add(box.value);else this.selected.delete(box.value);this.apply();};
  root.querySelector('[data-business-all]').onclick=()=>{for(const name of this.matches())this.selected.add(name);this.apply();};
  root.querySelector('[data-business-clear]').onclick=()=>{this.selected.clear();this.apply();};
  root.addEventListener('toggle',()=>{if(root.open){this.fit();this.search.focus({preventScroll:true});}});
  root.querySelector('summary').addEventListener('click',()=>requestAnimationFrame(()=>{if(root.open)this.fit();}));
  root.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();root.open=false;root.querySelector('summary').focus({preventScroll:true});}});
  document.addEventListener('click',e=>{if(root.open&&!e.composedPath().includes(root))root.open=false;});
  window.addEventListener('resize',()=>{if(root.open)this.fit();});this.setRows(rows);
 }
 setRows(rows){
  this.options=[...new Set(rows.map(r=>r.requirement).filter(Boolean))].sort((a,b)=>{
   const x=preferred.indexOf(a),y=preferred.indexOf(b);return(x<0?999:x)-(y<0?999:y)||a.localeCompare(b,'zh');
  });
  this.selected=new Set([...this.selected].filter(name=>this.options.includes(name)));this.render();
 }
 setSelected(names){this.selected=new Set(names.filter(n=>this.options.includes(n)));this.render();}
 matches(){const term=this.search.value.trim().toLocaleLowerCase();return this.options.filter(n=>!term||n.toLocaleLowerCase().includes(term));}
 apply(){this.render();this.onChange([...this.selected]);}
 fit(){const box=this.root.getBoundingClientRect(),p=this.root.querySelector('.case-id-filter-panel');const width=Math.min(340,innerWidth-32);p.style.width=width+'px';p.style.left=Math.max(12-box.left,Math.min(0,innerWidth-12-box.left-width))+'px';const below=innerHeight-box.bottom-12,above=box.top-12,up=below<200&&above>below;p.style.top=up?'auto':'calc(100% + 6px)';p.style.bottom=up?'calc(100% + 6px)':'auto';p.style.maxHeight=Math.max(120,Math.min(420,up?above:below))+'px';}
 render(){
  const names=this.matches(),html=names.map(n=>'<label class="requirement-business-option"><input type="checkbox" data-business-option value="'+escape(n)+'"><span>'+escape(n)+'</span></label>').join('')||'<p>没有匹配的业务分类</p>';
  if(html!==this.markup){this.list.innerHTML=html;this.markup=html;}
  for(const box of this.list.querySelectorAll('[data-business-option]'))box.checked=this.selected.has(box.value);
  this.root.querySelector('[data-business-label]').textContent=this.selected.size===1?'业务分类：'+[...this.selected][0]:this.selected.size?'业务分类：已选 '+this.selected.size+' 项':'业务分类：全部';
  this.root.querySelector('[data-business-count]').textContent='匹配 '+names.length+' 项 · 已选 '+this.selected.size+' 项';
  this.root.querySelector('[data-business-clear]').disabled=!this.selected.size;
  this.root.querySelector('[data-business-all]').disabled=!names.length||names.every(n=>this.selected.has(n));
  if(this.root.open)this.fit();
 }
}
