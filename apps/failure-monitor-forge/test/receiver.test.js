const {test}=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const load=Module._load;
let data, admin, moved, writes, fixed, reads;
const kvs={
  get:async k=>data.get(k),
  set:async(k,v,o)=>{if(o?.keyPolicy==='FAIL_IF_EXISTS' && data.has(k)) throw Error('exists');data.set(k,v);},
  delete:async k=>data.delete(k)
};
const reply=value=>({ok:true,json:async()=>value});
const api={
  route:(parts,...values)=>String.raw({raw:parts},...values),
  webTrigger:{getUrl:async()=> 'https://test.webtrigger.atlassian.app/public/test'},
  asUser:()=>({requestJira:async path=>{
    if(path.includes('mypermissions')) return reply({permissions:{ADMINISTER_PROJECTS:{havePermission:admin}}});
    if(path.endsWith('statuses')) return reply([{name:'Bug',statuses:[{id:'3'}]}]);
    return reply({id:'10',key:'PAY'});
  }}),
  asApp:()=>({requestJira:async(path,opts)=>{
    reads++;
    if(opts.method){writes.push(JSON.parse(opts.body));return reply({key:'PAY-1',id:'77'});}
    if(path.includes('/project/')) return reply({id:'10',key:'PAY'});
    if(path.includes('changelog')) return reply({isLast:true,values:[{created:'2026-01-02',items:[{field:'status',to:'3'}]}]});
    return reply({id:'77',key:'PAY-1',fields:{project:{id:moved?'20':'10'},status:{id:fixed?'3':'1'}}});
  }})
};
Module._load=function(name,...args){
  if(name==='@forge/api') return api;
  if(name==='@forge/kvs') return {kvs};
  return load.call(this,name,...args);
};
const {settings}=require('../src/connections');
const {receive}=require('../src');
Module._load=load;
const context={accountId:'admin',extension:{project:{id:'10'}}};
const create=async()=> (await settings({context,payload:{action:'create',service:'pay',issueType:'Bug',fixed:['3']}})).key.split('.').slice(2).join('.');
const send=(key,fields={})=>receive({headers:{authorization:['Bearer '+key]},body:JSON.stringify({
  version:1,service:'pay',environment:'prod',code:'PAYMENT',reportId:'one',count:3,samples:[],
  firstSeen:'2026-01-01',lastSeen:'2026-01-01',jira:{projectKey:'PAY'},...fields
})});
test.beforeEach(()=>{data=new Map();admin=true;moved=fixed=false;writes=[];reads=0;});
test('only project admins can issue or revoke keys',async()=>{
  admin=false; await assert.rejects(create);
  await assert.rejects(settings({context,payload:{action:'revoke',id:'a'.repeat(24)}}));
});
test('wrong installation, project, revoked and legacy keys fail before Jira access',async()=>{
  const key=await create(), original=data;
  data=new Map();await create();assert.equal((await send(key)).statusCode,401);
  data=original;
  assert.equal((await send(key,{jira:{projectKey:'OTHER'}})).statusCode,403);
  assert.equal((await send(key,{samples:[null]})).statusCode,400);
  assert.equal((await send('test')).statusCode,401);
  await settings({context,payload:{action:'revoke',id:key.split('.')[0].slice(3)}});
  assert.equal((await send(key)).statusCode,401);
  assert.equal(reads,0);
});
test('deduplicates concurrency, keeps counts across rotation and blocks moved tickets',async()=>{
  const key=await create();
  assert.deepEqual((await Promise.all([send(key),send(key)])).map(x=>x.statusCode).sort(),[201,409]);
  assert.equal(writes[0].fields.project.id,'10');
  const replacement=await create();
  for(let i=0;i<2;i++) assert.equal((await send(replacement,{reportId:'two'})).statusCode,200);
  assert.equal(writes.length,2);assert.equal(writes[1].count,6);
  moved=true;assert.equal((await send(key,{reportId:'three'})).statusCode,503);assert.equal(writes.length,2);
});
test('reuses reopened issue, suppresses old evidence, links fresh episode',async()=>{
  const key=await create(); await send(key);fixed=true;
  assert.equal(JSON.parse((await send(key)).body).status,'stale_report');
  fixed=false;assert.equal((await send(key)).statusCode,200);fixed=true;
  assert.equal((await send(key,{reportId:'new',firstSeen:'2026-01-03',lastSeen:'2026-01-03'})).statusCode,201);
  assert.equal(writes.length,3); assert.equal(writes[2].type.name,'Relates');
});

test('project keys accept SDK service names without a project key',async()=>{
  const key=await create();
  assert.equal((await send(key,{service:'other',jira:undefined})).statusCode,201);
  assert.equal(writes[0].fields.project.id,'10');
  assert.equal((await send(key,{service:'bad service'})).statusCode,400);
});
test('existing service-bound keys remain restricted',async()=>{
  const key=await create();
  const row=data.get('connection-10-'+key.split('.')[0].slice(3));
  row.service='pay';
  assert.equal((await send(key,{service:'other'})).statusCode,403);
  assert.equal((await send(key)).statusCode,201);
});
test('Get started cannot issue a key for a project without admin permission',async()=>{
  const globalContext={accountId:'user',extension:{}};
  admin=false;
  await assert.rejects(settings({context:globalContext,payload:{action:'create',projectId:'10',issueType:'Bug',fixed:['3']}}));
  await assert.rejects(settings({context:globalContext,payload:{action:'create',projectId:'../other',issueType:'Bug',fixed:['3']}}));
  admin=true;
  const result=await settings({context:globalContext,payload:{action:'create',projectId:'10',issueType:'Bug',fixed:['3']}});
  assert.match(result.key,/^fm1\./);
});
