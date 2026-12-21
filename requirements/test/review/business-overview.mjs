const reportSiteBase=new URL('../../../',import.meta.url).pathname;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[char]));

export function installBusinessOverview({environment, sections, modelReports, currentRows, summarize, api}) {
  const grid = document.getElementById('business-grid');
  const caption = document.getElementById('business-caption');
  const total = document.getElementById('business-total');
  const shortcuts = document.createElement('nav');
  shortcuts.className = 'business-shortcuts';
  shortcuts.setAttribute('aria-label','报告入口');
  shortcuts.innerHTML = '<a>评测指标</a><a>测试报告</a>';
  document.querySelector('.portal-top-caption')?.after(shortcuts);
  const [metricsLink,casesLink]=shortcuts.children;
  let rendered = '';

  function reportLink(section, profiles) {
    if (!profiles.length) return '';
    const url = new URL(`${reportSiteBase}requirements/${environment}/agent/`, location.origin);
    url.searchParams.set('models', profiles.map(profile => profile.id).join(','));
    url.searchParams.set('section', section.id);
    if (profiles.length === 1) url.searchParams.set('view', 'cases');
    url.hash = 'charts';
    return url.pathname + url.search + url.hash;
  }

  function uiLink(panel, rows, profiles) {
    if (!rows.length) return '';
    const url = new URL(`${reportSiteBase}requirements/${environment}/${panel}/`, location.origin);
    url.searchParams.set('cases', rows.map(row => row.case_id).join(','));
    if (profiles.length) url.searchParams.set('models', profiles.map(profile => profile.id).join(','));
    return `<a href="${escapeHtml(url.pathname + url.search)}">${panel === 'mac' ? 'Mac' : 'iOS'} UI（${rows.length}）</a>`;
  }

  function statistics(rows) {
    const summary = summarize(rows);
    const rate = summary.rate === null ? '—' : `${(summary.rate * 100).toFixed(1)}%`;
    const state = !rows.length ? ['empty', '暂无用例'] : summary.failed ? ['fail', '存在失败'] :
      summary.excluded ? ['pending', '存在待处理用例'] : ['pass', '通过'];
    const counts = api.statusEntries(rows).map(([key, label, count]) =>
      `<span><i class="dot ${escapeHtml(key)}"></i>${escapeHtml(label)}<b>${count}</b></span>`).join('');
    return {summary, rate, state, counts};
  }

  function renderCard(section, profiles, modelRows, uiRows) {
    const modelData = profiles.map(profile => {
      const rows = modelRows.get(profile.id).filter(row => sections.models?.[profile.id]?.[row.case_id] === section.id);
      return {profile, rows, ...statistics(rows)};
    });
    const ui = Object.fromEntries(['mac','ios'].map(panel => [panel, uiRows.filter(row =>
      row.panel === panel && sections.ui?.[panel]?.[row.case_id] === section.id)]));
    const href = reportLink(section, profiles);
    const name = escapeHtml(section.name);
    const title = href ? `<a class="business-card-title" href="${escapeHtml(href)}">${name}</a>` : `<span class="business-card-title">${name}</span>`;
    const one = modelData.length === 1 ? modelData[0] : null;
    const ring = one ? `<span class="ring ${one.summary.rate === null ? 'ring-empty' : ''}" style="--ring:${one.summary.rate === null ? '#e7edf2' : `conic-gradient(#32c85c 0 ${one.summary.rate * 100}%,#ff4b55 ${one.summary.rate * 100}% 100%)`}"><b>${one.rate}</b></span>` : '';
    const state = one ? `<span class="state ${one.state[0]}">${one.state[1]}</span>` : '';
    const values = one ? `<div class="card-metrics"><span><i class="dot"></i>总计<b>${one.rows.length}</b></span>${one.counts}</div>` :
      `<div class="business-model-comparison">${modelData.map(item => `<div data-business-model="${escapeHtml(item.profile.id)}"><strong>${escapeHtml(item.profile.label)}</strong><span>通过率 ${item.rate}</span><small>总计 ${item.rows.length} · 通过 ${item.summary.passed} · 失败 ${item.summary.failed}</small></div>`).join('') || '<span>所选模型暂无报告</span>'}</div>`;
    const action = href ? `<a href="${escapeHtml(href)}">${profiles.length > 1 ? '查看模块对比' : '查看模块报告'} ↗</a>` : '';
    const uiCount = ui.mac.length + ui.ios.length;
    return `<article class="module-card business-module-card" data-business-section="${escapeHtml(section.id)}"><div class="card-copy"><span class="card-eyebrow">${environment.toUpperCase()}</span><strong>${title}</strong><span class="description">${escapeHtml(section.description)}</span>${state}</div>${ring}${values}<div class="business-actions">${uiCount ? `<span>UI 用例 ${uiCount} 条</span>` : ''}${uiLink('mac',ui.mac,profiles)}${uiLink('ios',ui.ios,profiles)}${action}</div></article>`;
  }

  const beginNavigation = event => {
    const link = event.target.closest('a');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    document.documentElement.dataset.agentLeaving = 'true';
    document.documentElement.dataset.agentStartup = 'pending';
  };
  grid.addEventListener('click',beginNavigation);
  document.querySelector('.portal-brand')?.addEventListener('click',beginNavigation);

  return {
    mount() {
      const profiles = modelReports?.profiles || [];
      const brand = document.querySelector('.portal-brand');
      const brandUrl = new URL(`${reportSiteBase}requirements/${environment}/agent/`,location.origin);
      if (profiles.length) brandUrl.searchParams.set('models',profiles.map(profile => profile.id).join(','));
      brandUrl.hash='charts';
      if (brand && brand.href !== brandUrl.href) brand.href=brandUrl.href;
      if(metricsLink.href!==brandUrl.href)metricsLink.href=brandUrl.href;
      casesLink.hidden=profiles.length!==1;
      brandUrl.searchParams.set('view','cases');
      if(casesLink.href!==brandUrl.href)casesLink.href=brandUrl.href;
      const modelRows = new Map(profiles.map(profile => [profile.id, modelReports.allRows(profile.id)]));
      const uiRows = currentRows().filter(row => ['mac','ios'].includes(row.panel));
      const signature = JSON.stringify([profiles.map(profile => profile.id),
        [...modelRows.values()].map(rows => rows.map(row => [row.case_id,row.current_status || row.status])),
        uiRows.map(row => [row.panel,row.case_id,row.current_status || row.status])]);
      if (signature !== rendered) {
        rendered = signature;
        caption.textContent = profiles.length === 1 ? `${environment.toUpperCase()} · ${profiles[0].label}` :
          profiles.length > 1 ? `${environment.toUpperCase()} · 已选 ${profiles.length} 个模型，分别展示结果` : `${environment.toUpperCase()} · 所选模型暂无报告`;
        total.textContent = `${sections.sections.length} 个业务模块`;
        grid.innerHTML = sections.sections.map(section => renderCard(section,profiles,modelRows,uiRows)).join('');
      }
      if (!document.documentElement.dataset.agentLeaving && ['pending','failed'].includes(document.documentElement.dataset.agentStartup)) {
        document.documentElement.dataset.agentStartup = 'ready';
      }
    }
  };
}
