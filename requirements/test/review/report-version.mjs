// Standalone regression snapshots share navigation, but keep their own evidence roots.
const registryURL = new URL(document.body.dataset.reportVersions || '../report-versions.json', import.meta.url);
const registry = await fetch(registryURL, {cache: 'no-store'})
  .then(response => response.ok ? response.json() : null).catch(() => null);
const pagePath = location.pathname.replace(/index\.html$/, '');
const previous = document.body.dataset.reportVersion === 'previous' || registry?.previous?.path === pagePath;
const target = previous ? registry?.current : registry?.previous;
const link = document.createElement('a');
link.dataset.reportVersionSwitch = '';
link.textContent = previous ? '最新版本' : '上一版本';
if (target?.path && target.path !== pagePath) {
  link.title = previous ? '切换到最新报告' : '切换到上一份报告数据';
} else {
  link.setAttribute('aria-disabled', 'true');
  link.title = !registry ? '版本信息加载失败' : previous ? '无法找到最新版本报告' : '还没有上一版本报告';
}

function updateLink() {
  if (!target?.path || target.path === pagePath) return;
  const url = new URL(target.path, location.origin);
  url.search = location.search;
  if (url.searchParams.has('report_version')) url.searchParams.delete('report_version');
  url.hash = '#charts';
  if (link.href !== url.href) link.href = url.href;
}

// Case selection can replace the URL without remounting the toolbar.
link.addEventListener('click', updateLink);
export function mountVersionSwitch(navigation) {
  updateLink();
  if (link.parentElement !== navigation) navigation.append(link);
}
