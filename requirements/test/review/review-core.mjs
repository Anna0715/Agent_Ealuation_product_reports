export const labels = { pass: '通过', fail: '失败', skip: '待复核', pending_qa: '待 QA 复核', pending_fix: '待修复', deferred: '延期' };
// A missing execution is distinct from an execution belonging to another client.
// Keep explicit preflight states for a definition dedicated to this client.
export function reportPendingForClient(details, panel) {
  if (!details?.report_pending_platform) return false;
  const ownPreflight = details.platform === panel && !details.executed_at
    && ['阻塞', '未验证', '暂停'].includes(details.status);
  return !ownPreflight;
}
const integer = value => Number.isSafeInteger(value) && value >= 0;
const same = (a, b) => a === null || b === null ? a === b :
  a.business_status === b.business_status && a.business_reason === b.business_reason
  && JSON.stringify(a.failure_categories) === JSON.stringify(b.failure_categories);
export function validOverride(value) {
  return value === null || value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).sort().join(',') === 'business_reason,business_status,failure_categories'
    && Object.hasOwn(labels, value.business_status) && typeof value.business_reason === 'string'
    && !!value.business_reason.trim() && value.business_reason.length <= 6000
    && !/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(value.business_reason)
    && Array.isArray(value.failure_categories) && value.failure_categories.length <= 20
    && value.failure_categories.every(x => typeof x === 'string' && x.trim() && x.length <= 100 && !/[\u0000-\u001f\u007f-\u009f]/.test(x))
    && new Set(value.failure_categories).size === value.failure_categories.length
    && (['fail', 'pending_fix'].includes(value.business_status) || !value.failure_categories.length);
}
const validSourceEvent = event => /^review-[a-f0-9]{24}$/.test(event.source_report_id || '')
  && integer(event.source_revision) && event.source_revision > 0 && validOverride(event.source_before)
  && !same(event.source_before, event.after);
export function validateSnapshot(value, base, userId) {
  if (!value || value.schema !== 'ai_assistant.cloud_review.v1' || !integer(value.revision)
    || !['report_id', 'run_id', 'environment', 'source_digest'].every(key => value.identity?.[key] === base.identity[key])
    || value.current_actor?.id !== userId || !['viewer', 'reviewer'].includes(value.current_actor.role)
    || typeof value.current_actor.name !== 'string' || !Array.isArray(value.cases) || !Array.isArray(value.history)) throw Error('云端报告或账号身份不匹配，未应用更改。');
  const ids = new Set(base.rows.map(row => row.case_id));
  const seen = new Set(), replay = new Map();
  for (const row of value.cases) {
    if (!ids.has(row.case_id) || seen.has(row.case_id) || !integer(row.version) || row.version > value.revision || !validOverride(row.override)) throw Error('云端用例集合或复核结果无效。');
    seen.add(row.case_id);
  }
  if (seen.size !== ids.size || value.history.length !== value.revision) throw Error('云端用例或审计记录不完整。');
  for (const [index, event] of value.history.entries()) {
    const old = replay.get(event.case_id) || { override: null, version: 0 };
    if (event.revision !== index + 1 || !ids.has(event.case_id) || !validOverride(event.before) || !validOverride(event.after)
      || !same(event.before, old.override) || same(event.before, event.after) && !validSourceEvent(event) || typeof event.actor !== 'string'
      || typeof event.actor_name !== 'string' || !Number.isFinite(Date.parse(event.at))) throw Error('云端审计不连续，未应用更改。');
    replay.set(event.case_id, { override: event.after, version: old.version + 1, updated_by: event.actor, updated_at: event.at });
  }
  for (const row of value.cases) {
    const expected = replay.get(row.case_id) || { override: null, version: 0, updated_by: null, updated_at: null };
    if (!same(row.override, expected.override) || row.version !== expected.version || row.updated_by !== expected.updated_by || row.updated_at !== expected.updated_at) throw Error('复核结果与审计记录不一致。');
  }
  return value;
}
// Display-only wording is tied to this exact execution, never to the case ID alone.
export function plainLanguageFor(item, entry) {
  if (!entry || typeof entry.source_reason !== 'string'
    || entry.source_reason !== item.statusDetails?.message
    || entry.source_original_status !== item.status
    || entry.source_executed_at_ms !== (item.stop || null)
    || typeof entry.text !== 'string' || !entry.text.trim()) return undefined;
  return { source_reason: entry.source_reason, text: entry.text };
}
export function hasPlainLanguage(row) {
  return row?.plain_language?.source_reason === String(row?.reason || '')
    && (!row.plain_language.source_status || row.plain_language.source_status === row.status)
    && typeof row?.plain_language?.text === 'string' && !!row.plain_language.text.trim();
}
export function automaticReason(row) {
  const review = row.review_reuse;
  const manual = row.override || row.inherited_override || row.reviewed
    || review && !review.source_reset && !review.source_workflow_released && !review.source_deferral_released
      && (review.mode === 'live_source' || review.mode === 'saved_remote_manual_priority' || review.actor || review.actor_name);
  return !manual && hasPlainLanguage(row) ? row.plain_language.text : row.reason;
}
export function displayedReason(row) {
  return row.reviewed ? row.current_reason : automaticReason(row);
}
export function currentRows(base, snapshot) {
  const overrides = new Map((snapshot?.cases || []).map(row => [row.case_id, row]));
  return base.rows.map(row => {
    const saved = overrides.get(row.case_id);
    return { ...row, current_status: saved?.override?.business_status || row.status,
      current_reason: saved?.override ? saved.override.business_reason : automaticReason(row), saved, reviewed: !!saved?.override };
  });
}
export function summarize(rows) {
  return rows.reduce((counts, row) => { counts[row.current_status] = (counts[row.current_status] || 0) + 1; return counts; }, {});
}
