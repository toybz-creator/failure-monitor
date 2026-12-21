const {test} = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const load = Module._load;
const data = new Map();
let issues = 0;
const kvs = {
  get:async k=>data.get(k),
  set:async(k,v,o)=>{if(o?.keyPolicy==='FAIL_IF_EXISTS' && data.has(k)) throw Error('exists');data.set(k,v);},
  delete:async k=>data.delete(k)
};
const api = {
  route:(parts,...values)=>String.raw({raw:parts},...values),
  asApp:()=>({requestJira:async (path,opts)=>{
    if(opts.method==='POST') return {ok:true,json:async()=>({key:'CBR-'+(++issues)})};
    return {ok:true,json:async()=>({fields:{status:{statusCategory:{key:'indeterminate'}}}})};
  }})
};
Module._load = function(name,...args) {
  if(name==='@forge/api') return api;
  if(name==='@forge/kvs') return {kvs};
  return load.call(this,name,...args);
};
const receiver = require('../src');
Module._load = load;
test('rejects unauthorized and malformed reports',async()=>{
  process.env.MONITOR_TOKEN='test'; process.env.JIRA_PROJECT_KEY='CBR';
  assert.equal((await receiver.receive({headers:{},body:'{}'})).statusCode,401);
  assert.equal((await receiver.receive({headers:{authorization:['Bearer test']},body:'{}'})).statusCode,400);
});
test('creates one issue and associates subsequent reports',async()=>{
  const report={version:1,reportId:'r1',service:'pay',environment:'prod',code:'PAYMENT_ERROR',count:3,
    firstSeen:'2026-01-01T10:00:00Z',lastSeen:'2026-01-01T10:01:00Z',samples:[{message:'timeout'}],jira:{projectKey:'CBR'}};
  const event={headers:{authorization:['Bearer test']},body:JSON.stringify(report)};
  assert.equal((await receiver.receive(event)).statusCode,201);
  assert.equal((await receiver.receive(event)).statusCode,200);
  assert.equal(issues,1);
});
test('suppresses stale reports and creates a fresh episode after resolution',async()=>{
  process.env.MONITOR_TOKEN='test'; process.env.JIRA_PROJECT_KEY='CBR';
  const report={version:1,reportId:'episode',service:'pay',environment:'prod',code:'RECURRING',count:3,
    firstSeen:'2026-01-01T10:00:00Z',lastSeen:'2026-01-01T10:01:00Z',samples:[{message:'timeout'}],jira:{projectKey:'CBR'}};
  const event={headers:{authorization:['Bearer test']},body:JSON.stringify(report)};
  const first=await receiver.receive(event);
  assert.equal(first.statusCode,201);
  const original=api.asApp;
  api.asApp=()=>({requestJira:async(path,opts)=>opts.method==='POST'
    ? {ok:true,json:async()=>({key:'CBR-'+(++issues)})}
    : {ok:true,json:async()=>({fields:{status:{statusCategory:{key:'done'}},resolutiondate:'2026-01-01T11:00:00Z'}})}});
  try {
    assert.equal(JSON.parse((await receiver.receive(event)).body).status,'stale_report');
    report.firstSeen='2026-01-01T12:00:00Z';report.lastSeen='2026-01-01T12:01:00Z';report.reportId='fresh';
    event.body=JSON.stringify(report);
    assert.equal((await receiver.receive(event)).statusCode,201);
  } finally { api.asApp=original; }
});
test('concurrent reports cannot create two issues',async()=>{
  const report={version:1,reportId:'race',service:'pay',environment:'prod',code:'RACE',count:3,
    firstSeen:'2026-01-01T10:00:00Z',lastSeen:'2026-01-01T10:01:00Z',samples:[],jira:{projectKey:'CBR'}};
  const event={headers:{authorization:['Bearer test']},body:JSON.stringify(report)};
  const results=await Promise.all([receiver.receive(event),receiver.receive(event)]);
  assert.deepEqual(results.map(x=>x.statusCode).sort(),[201,409]);
});
