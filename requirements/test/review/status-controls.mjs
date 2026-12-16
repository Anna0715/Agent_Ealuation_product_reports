// Presentation only: use the same effective rows as the saved review projection.
export function installStatusControls(getRows, onChange) {
  const api = window.AgentTestBrowser;
  const read = () => new URL(location.href).searchParams.get('resultStatus') || '';
  let selected = read(), rows = getRows();
  const summary = document.createElement('div');
  summary.className = 'report-status-summary';
  summary.setAttribute('aria-label', '按当前结果统计');
  const shortcuts = document.createElement('div');
  shortcuts.className = 'report-status-filters';
  shortcuts.setAttribute('role', 'group');
  shortcuts.setAttribute('aria-label', '状态统计快捷筛选');
  let focusedControl = null;
  const inControls = node => node instanceof Node && (summary.contains(node) || shortcuts.contains(node));
  window.addEventListener('focusin', event => {
    focusedControl = inControls(event.target) ? event.target.closest('[data-report-status]') : null;
  }, true);
  window.addEventListener('pointerdown', event => {
    if (!inControls(event.target)) focusedControl = null;
  }, true);

  function select(key) {
    selected = key && key === selected ? '' : key;
    const url = new URL(location.href);
    if (selected) url.searchParams.set('resultStatus', selected);
    else url.searchParams.delete('resultStatus');
    history.replaceState(history.state, '', url);
    // Clear only Allure's aggregate status; search, module and tag stay intact.
    window.__allureReviewClearStatus?.();
    render();
    onChange();
  }
  const activate = event => {
    const button = event.target.closest('[data-report-status]');
    if (button && inControls(button)) select(button.dataset.reportStatus);
  };
  summary.addEventListener('click', activate);
  shortcuts.addEventListener('click', activate);
  // Allure's document-capture shortcuts otherwise consume Enter/Space before
  // native buttons can activate, or navigate a case behind the focused control.
  for (const type of ['keydown', 'keyup']) window.addEventListener(type, event => {
    const button = event.target.closest?.('[data-report-status]');
    if (!button || !inControls(button)) return;
    event.stopImmediatePropagation();
    if (['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      if (type === 'keydown' && !event.repeat) button.click();
    }
  }, true);

  // Preserve focused buttons when a pressed state or cloud count changes.
  function updateButtons(container, choices) {
    const existing = new Map([...container.children].map(node => [node.dataset.reportStatus, node]));
    for (let index = 0; index < choices.length; index++) {
      const [key, label, count] = choices[index];
      let button = existing.get(key);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.dataset.reportStatus = key;
        button.append(document.createElement('span'), document.createElement('b'));
      }
      existing.delete(key);
      if (container.children[index] !== button) container.insertBefore(button, container.children[index] || null);
      const [caption, number] = button.children;
      if (caption.textContent !== label) caption.textContent = label;
      if (number.textContent !== String(count)) number.textContent = String(count);
      const pressed = String(selected === key);
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    }
    for (const button of existing.values()) button.remove();
  }

  let resizeFrame = 0, gridColumns = 0;
  function resize() {
    const count = summary.children.length, width = summary.getBoundingClientRect().width;
    if (!count || !width) return;
    const columns = Math.min(Math.ceil(count / 2), Math.max(1, Math.floor((width + 8) / 84)));
    if (columns !== gridColumns) {
      gridColumns = columns;
      summary.style.setProperty('--report-status-columns', columns);
    }
  }
  new ResizeObserver(() => {
    if (!resizeFrame) resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; resize(); });
  }).observe(summary);

  function render() {
    const counts = api.statusCounts(rows);
    // Retain the normal ordering when the selected status becomes empty.
    const entries = api.statusEntries(selected && !counts[selected]
      ? [...rows, {reviewed: true, current_status: selected}] : rows)
      .map(([key, label]) => [key, label, counts[key] || 0]);
    updateButtons(summary, entries);
    const captions = {fail: 'Failed', pass: 'Passed', skip: 'Skipped'};
    updateButtons(shortcuts, [['', 'Total', rows.length], ...entries.map(([key, label, count]) => [key, captions[key] || label, count])]);
    mount();
  }
  function mount() {
    const native = document.querySelector('[data-testid="metadata-item-passed"],[data-testid="metadata-item-failed"],[data-testid="metadata-item-skipped"],[data-testid="metadata-item-broken"],[data-testid="metadata-item-unknown"]')?.parentElement;
    const total = document.querySelector('[data-testid="metadata-item-total"]');
    const metadata = native?.parentElement || total?.parentElement?.parentElement;
    if (metadata) {
      if(native)native.dataset.reportStatusAggregate = '';
      // Empty native results omit status buttons; the total row still anchors controls.
      metadata.dataset.reportStatusMetadata = '';
      if (summary.previousElementSibling !== metadata) metadata.after(summary);
      resize();
    }
    const nativeFilters = document.querySelector('[data-testid="tab-all"]')?.parentElement;
    if (nativeFilters) {
      nativeFilters.dataset.reportStatusAggregate = '';
      if (shortcuts.previousElementSibling !== nativeFilters) nativeFilters.after(shortcuts);
    }
    if (total && !total.dataset.reportStatusReset) {
      total.dataset.reportStatusReset = '';
      total.addEventListener('click', () => select(''));
    }
    for (const button of document.querySelectorAll('button')) {
      if (/^(Clear filters|清除过滤器|清除筛选|清空筛选)$/.test(button.textContent.trim()) && !button.dataset.reportStatusReset) {
        button.dataset.reportStatusReset = '';
        button.addEventListener('click', () => select(''));
      }
    }
    // Native rerenders may remove and reinsert our container. Restore only a
    // control that actually had focus, never steal focus from search or dialogs.
    if (focusedControl?.isConnected && document.activeElement === document.body) focusedControl.focus({preventScroll: true});
  }
  window.addEventListener('popstate', () => { selected = read(); render(); onChange(); });
  return {
    update(next) { rows = next; render(); },
    mount,
    get selection() { return selected ? {key: selected, predicate: row => api.statusKey(row) === selected} : null; }
  };
}
