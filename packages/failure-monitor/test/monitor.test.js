const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMonitor, sanitize } = require('../src');
const config = {service:'payments',environment:'production',endpoint:'https://example.test',apiKey:'test',defaults:{threshold:{count:2,window:'1m'},jira:{projectKey:'CBR'}}};
test('shared registration, overrides and conflicts', () => {
  const m = createMonitor(); m.init(config); m.init(config);
  const a = m.track({code:'PAYMENT_ERROR'});
  assert.equal(a,m.track({code:'PAYMENT_ERROR'}));
  assert.throws(() => m.track({code:'PAYMENT_ERROR',threshold:{count:3,window:'1m'}}));
  assert.throws(() => m.init({...config,service:'other'}));
});
test('groups causes and counts distinct executions within window', async () => {
  let clock = 100000, sent = [];
  const m = createMonitor({now:()=>clock,send:async (_,options)=>{sent.push(JSON.parse(options.body));return {ok:true};}});
  m.init(config); const f = m.track({code:'PAYMENT_ERROR'});
  await f.capture(Error('timeout'),{executionId:'a',operation:'pay'});
  await f.capture(Error('403'),{executionId:'a'});
  assert.equal(sent.length,0);
  clock += 60001;
  await f.capture(Error('500'),{executionId:'b'});
  assert.equal(sent.length,0);
  await f.capture(Error('timeout token=abc'),{executionId:'c'});
  assert.equal(sent.length,1);
  assert.equal(sent[0].count,2);
  assert.equal(sent[0].samples[1].message.includes('abc'),false);
});
test('delivery failures preserve application execution and retry report identity', async () => {
  const reports = [];
  const m = createMonitor({send:async (_,options)=>{reports.push(JSON.parse(options.body));if(reports.length===1) throw Error('offline');return {ok:true};}});
  m.init({...config,defaults:{...config.defaults,threshold:{count:1,window:'1m'}}});
  const f = m.track({code:'PAYMENT_ERROR'});
  await f.capture(Error('first'),{executionId:'a'});
  await f.capture(Error('second'),{executionId:'b'});
  assert.equal(reports[0].reportId,reports[1].reportId);
});
test('redacts common credentials', () => {
  assert.equal(sanitize('Bearer abc token=secret user@example.com').includes('secret'),false);
});
test('owner and lifecycle overrides are included in reports',async()=>{
  let report;
  const m=createMonitor({send:async(_,o)=>{report=JSON.parse(o.body);return {ok:true};}});
  m.init({...config,defaults:{...config.defaults,threshold:{count:1,window:'1m'},owner:{accountId:'default'},lifecycle:{fixedStatusIds:['10002']}}});
  await m.track({code:'PAYMENT_ERROR',owner:{accountId:'feature'}}).capture(Error('timeout'));
  assert.equal(report.owner.accountId,'feature');
  assert.deepEqual(report.lifecycle.fixedStatusIds,['10002']);
});
test('reports subsequent occurrences after reaching the threshold',async()=>{
  const reports=[];
  let time=Date.parse('2026-01-01T10:00:00Z');
  const monitor=createMonitor({now:()=>time,send:async(url,options)=>{
    reports.push(JSON.parse(options.body)); return {ok:true};
  }});
  monitor.init({service:'Backend',environment:'prod',endpoint:'https://example.com',apiKey:'test',
    appName:'Task Alert',showLabels:false});
  const track=monitor.track({code:'EMAIL_PROCESSING',threshold:{count:10,window:'30m'}});
  for(let i=0;i<30;i++) { await track.capture('error'); time+=60000; }
  // Threshold must be reached inside the configured window.
  assert.equal(reports[0].count,10);
  assert.equal(reports.reduce((n,r)=>n+r.count,0),30);
  assert.equal(reports[0].appName,'Task Alert');
  assert.equal(reports[0].showLabels,false);
});

test('project-scoped key works without endpoint or Jira project configuration',async()=>{
  const reports=[];
  const endpoint='https://test.webtrigger.atlassian.app/public/test';
  const key='fm1.'+Buffer.from(endpoint).toString('base64url')+'.10-'+'a'.repeat(24)+'.'+'b'.repeat(43);
  const monitor=createMonitor({send:async(url,options)=>{
    assert.equal(url,endpoint);
    reports.push(JSON.parse(options.body));
    return {ok:true};
  }});
  monitor.init({service:'payments-api',environment:'production',apiKey:key});
  await monitor.track({code:'PAYMENT_ERROR',threshold:{count:1,window:'1m'}}).capture(Error('timeout'));
  assert.equal(reports[0].service,'payments-api');
  assert.equal(reports[0].jira.projectKey,undefined);
  assert.throws(()=>monitor.track({code:'OTHER',jira:{projectKey:'OTHER'}}));
});
