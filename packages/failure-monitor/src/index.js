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
  return String(value ?? '').replace(/fm1\.[\w-]+\.\d+-[a-f0-9]{24}\.[\w-]{43}/g, '[redacted]')
    .replace(/(bearer\s+)[^\s,;]+/gi, '$1[redacted]')
    .replace(/(token|password|secret|api[_-]?key|authorization)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[redacted]').slice(0, 500);
}
function createMonitor({send = (...args) => fetch(...args), now = Date.now, uuid = randomUUID} = {}) {
  let config, endpoint, credential;
  function connect(input) {
    if (!input.apiKey?.startsWith('fm1.')) {
      if (!input.endpoint) throw Error('Use a connection key from Jira project settings');
      return [input.endpoint,input.apiKey];
    }
    const match=/^fm1\.([A-Za-z0-9_-]+)\.(\d+-[a-f0-9]{24}\.[A-Za-z0-9_-]{43})$/.exec(input.apiKey);
    if (!match || input.endpoint || !input.defaults?.jira?.projectKey) throw Error('Invalid connection settings');
    const url=new URL(Buffer.from(match[1],'base64url').toString());
    const valid=/^[a-z0-9-]+\.webtrigger\.atlassian\.app$/.test(url.hostname) && /^\/public\/[\w-]+$/.test(url.pathname) ||
      /^[a-z0-9-]+\.hello\.atlassian-dev\.net$/.test(url.hostname) && /^\/x1\/[\w-]+$/.test(url.pathname);
    if (!valid || url.protocol!=='https:' || url.port || url.username || url.password || url.search || url.hash)
      throw Error('Invalid Forge destination');
    return [url.href,match[2]];
  }
  const registry = new Map();
  const groups = new Map();
  const pending = new Set();
  function init(input) {
    if (config) {
      if (JSON.stringify(config) !== JSON.stringify(input)) throw new Error('Conflicting initialization');
      return;
    }
    if (input.appName !== undefined && (typeof input.appName !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9 -]{0,39}$/.test(input.appName))) throw new Error('Invalid app name');
    if (input.showLabels !== undefined && typeof input.showLabels !== 'boolean') throw new Error('Invalid label visibility');
    if (!input.service || !input.environment || !input.apiKey) throw new Error('Missing monitor configuration');
    [endpoint,credential]=connect(input);
    config = {...structuredClone({...input, onReportingError:undefined}), onReportingError:input.onReportingError};
  }
  function track(def) {
    if (!config) throw new Error('Initialize monitor first');
    if (!/^[A-Z][A-Z0-9_-]{0,79}$/.test(def.code)) throw new Error('Invalid failure code');
    const threshold = {...{count:10,window:'30m'}, ...config.defaults?.threshold, ...def.threshold};
    if (!Number.isSafeInteger(threshold.count) || threshold.count < 1 || threshold.count > 10000) throw new Error('Invalid threshold');
    const windowMs = duration(threshold.window);
    const jira = {...config.defaults?.jira, ...def.jira};
    if(config.apiKey.startsWith('fm1.') && jira.projectKey!==config.defaults.jira.projectKey) throw Error('Project override rejected');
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
    if (!group.activated) group.events = group.events.filter(e => e.time > time - entry.windowMs);
    const id = context.executionId ? String(context.executionId) : uuid();
    if (!group.activated) group.ids=new Set(group.events.map(e=>e.id));
    if (!group.ids) group.ids = new Set();
    if (!group.ids.has(id)) {
      if (group.ids.size>=10000) group.ids.delete(group.ids.values().next().value);
      group.ids.add(id);
      if (group.events.length>=10000) group.events.shift();
      group.events.push({id,time,operation:sanitize(context.operation),type:sanitize(context.type),message:sanitize(error?.message ?? error)});
    }
    if (!group.activated && group.events.length < entry.definition.threshold.count) {
      // Bound deduplication to the current threshold window.
      group.ids = new Set(group.events.map(e=>e.id));
      return;
    }
    group.activated = true;
    if (group.sending) return group.sending;
    const task = (async () => {
      try {
        while (group.events.length || group.report) {
          if (!group.report) {
            const batch = group.events.splice(0);
            group.report = {version:1, reportId:uuid(), service:config.service, environment:config.environment,
              appName:config.appName, showLabels:config.showLabels, code, count:batch.length,
              firstSeen:new Date(batch[0].time).toISOString(), lastSeen:new Date(batch[batch.length-1].time).toISOString(),
              threshold:entry.definition.threshold, jira:entry.definition.jira, owner:entry.definition.owner,
              lifecycle:entry.definition.lifecycle, samples:batch.slice(-20).map(e=>({...e,time:new Date(e.time).toISOString()}))};
          }
          const response = await send(endpoint, {redirect:'error',method:'POST', headers:{'content-type':'application/json',authorization:'Bearer '+credential},
            body:JSON.stringify(group.report, (field, value) => field === 'id' ? undefined : value), signal:AbortSignal.timeout(10000)});
          if (!response.ok) throw new Error('Report HTTP '+response.status);
          const result = typeof response.json === 'function' ? await response.json().catch(()=>null) : null;
          if (['rearm','stale_report'].includes(result?.status)) {
            const batch = group.report;
            const cutoff = Date.parse(result.fixedAt);
            const recovered = Number.isFinite(cutoff) ? batch.samples.filter(e=>Date.parse(e.time)>cutoff)
              .map(e=>({...e,time:Date.parse(e.time)})) : [];
            group.events = [...recovered,...group.events].sort((a,b)=>a.time-b.time);
            group.ids = new Set(group.events.map(e=>e.id));
            group.report = undefined;
            group.activated = false;
            break;
          }
          group.report = undefined;
        }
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
const failureMonitor=createMonitor();
module.exports={failureMonitor,monitor:failureMonitor,createFailureMonitor:createMonitor,createMonitor,duration,sanitize};
