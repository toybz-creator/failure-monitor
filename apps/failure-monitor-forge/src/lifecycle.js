function fixedStatus(issue, ids) {
  return ids.length ? ids.includes(String(issue.fields?.status?.id)) : issue.fields?.status?.statusCategory?.key === 'done';
}
function enteredStatus(history, statusId) {
  let latest = null;
  for (const entry of history) {
    if (entry.items?.some(item=>item.field === 'status' && String(item.to) === String(statusId))) {
      const date = Date.parse(entry.created);
      if (Number.isFinite(date) && (latest === null || date > latest)) latest = date;
    }
  }
  return latest;
}
function freshEpisode(report, fixedAt) {
  return Number.isFinite(fixedAt) && Date.parse(report.firstSeen) > fixedAt;
}
function lifecycleSettings(requested, configured) {
  const allowed = (configured || '').split(',').map(s=>s.trim()).filter(Boolean);
  if (allowed.some(id=>!/^\d+$/.test(id))) throw Error('Invalid administrator status configuration');
  if (requested?.onRecurrence && requested.onRecurrence !== 'create_issue') throw Error('Unsupported recurrence policy');
  if (requested?.fixedStatusIds && (!Array.isArray(requested.fixedStatusIds) ||
      !requested.fixedStatusIds.length || requested.fixedStatusIds.some(id=>!allowed.includes(id)))) throw Error('Status override is not approved');
  return requested?.fixedStatusIds || allowed;
}
module.exports = {fixedStatus, enteredStatus, freshEpisode, lifecycleSettings};
