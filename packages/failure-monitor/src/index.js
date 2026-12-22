'use strict';
const { randomUUID } = require('node:crypto');

function duration(value) {
  const match = /^(\d+)(ms|s|m|h)$/.exec(value);
  if (!match) throw new Error('Invalid window');
  const ms = Number(match[1]) * ({ms:1,s:1000,m:60000,h:3600000}[match[2]]);
  if (!Number.isSafeInteger(ms) || ms < 1) throw new Error('Invalid window');
  return ms;
}
function sanitize(value) {
  return String(value ?? '').replace(/(bearer\s+)[^\s,;]+/gi, '$1[redacted]')
    .replace(/(token|password|secret|api[_-]?key|authorization)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[redacted]').slice(0, 500);
}
function createMonitor({send = (...args) => fetch(...args), now = Date.now, uuid = randomUUID} = {}) {
  let config;
  const registry = new Map();
  const groups = new Map();
  const pending = new Set();
  function init(input) {
    if (config) {
      if (JSON.stringify(config) !== JSON.stringify(input)) throw new Error('Conflicting initialization');
      return;
    }
    if (!input.service || !input.environment || !input.endpoint || !input.apiKey) throw new Error('Missing monitor configuration');
    config = {...structuredClone({...input, onReportingError:undefined}), onReportingError:input.onReportingError};
  }
  function track(def) {
    if (!config) throw new Error('Initialize monitor first');
    if (!/^[A-Z][A-Z0-9_]{0,79}$/.test(def.code)) throw new Error('Invalid failure code');
    const threshold = {...{count:10,window:'30m'}, ...config.defaults?.threshold, ...def.threshold};
    if (!Number.isSafeInteger(threshold.count) || threshold.count < 1 || threshold.count > 10000) throw new Error('Invalid threshold');
    const windowMs = duration(threshold.window);
    const jira = {...config.defaults?.jira, ...def.jira};
    const owner = {...config.defaults?.owner, ...def.owner};
    const lifecycle = {...config.defaults?.lifecycle, ...def.lifecycle};
    if (owner.accountId && typeof owner.accountId !== 'string') throw new Error('Invalid owner');
    if (lifecycle.fixedStatusIds && (!Array.isArray(lifecycle.fixedStatusIds) || lifecycle.fixedStatusIds.some(id=>typeof id !== 'string' || !/^\d+$/.test(id)))) throw new Error('Invalid fixed status IDs');
    if (lifecycle.onRecurrence && lifecycle.onRecurrence !== 'create_issue') throw new Error('Unsupported recurrence policy');
    const effective = {code:def.code, threshold, jira, owner, lifecycle};
    const old = registry.get(def.code);
    if (old) {
      if (JSON.stringify(old.definition) !== JSON.stringify(effective)) throw new Error('Conflicting failure registration');
      return old.handle;
    }
    const handle = {capture:(error, context = {}) => capture(def.code, error, context)};
    registry.set(def.code, {definition:effective, windowMs, handle});
    return handle;
  }
  async function capture(code, error, context = {}) {
    const entry = registry.get(code);
    if (!entry) throw new Error('Unknown failure code: ' + code);
    const time = now();
    let group = groups.get(code);
    if (!group) { group = {events:[]}; groups.set(code, group); }
    group.events = group.events.filter(e => e.time > time - entry.windowMs);
    const id = context.executionId ? String(context.executionId) : uuid();
    if (!group.events.some(e => e.id === id)) group.events.push({id,time,operation:sanitize(context.operation),type:sanitize(context.type),message:sanitize(error?.message ?? error)});
    if (group.events.length < entry.definition.threshold.count) return;
    if (!group.report) {
      group.report = {version:1, reportId:uuid(), service:config.service, environment:config.environment,
        code, count:group.events.length, firstSeen:new Date(group.events[0].time).toISOString(),
        lastSeen:new Date(time).toISOString(), threshold:entry.definition.threshold,
        jira:entry.definition.jira, owner:entry.definition.owner, lifecycle:entry.definition.lifecycle, samples:group.events.slice(-20).map(e => ({...e,time:new Date(e.time).toISOString()}))};
    }
    const report = group.report;
    if (group.sending) return group.sending;
    const task = (async () => {
      try {
        const response = await send(config.endpoint, {method:'POST', headers:{'content-type':'application/json',authorization:'Bearer '+config.apiKey},
          body:JSON.stringify(report), signal:AbortSignal.timeout(10000)});
        if (!response.ok) throw new Error('Report HTTP '+response.status);
        group.events = group.events.filter(e => e.time > time);
        group.report = undefined;
      } catch (error) {
        try { config.onReportingError?.(error); } catch {}
      } finally { group.sending = undefined; }
    })();
    group.sending = task;
    pending.add(task);
    try { await task; } finally { pending.delete(task); }
  }
  return {init, track, capture, flush:() => Promise.all([...pending])};
}
const failureMonitor = createMonitor();
module.exports = {failureMonitor, createFailureMonitor:createMonitor, monitor:failureMonitor, createMonitor, duration, sanitize};
