const {randomBytes, createHash, timingSafeEqual} = require('node:crypto');
const {kvs, WhereConditions} = require('@forge/kvs');
const api = require('@forge/api');
const digest = value => createHash('sha256').update(value).digest();
const prefix = project => 'connection-'+project+'-';
const tokenPattern = /^(\d+)-([a-f0-9]{24})\.([A-Za-z0-9_-]{43})$/;

async function authenticate(headers) {
  const value = headers?.authorization?.[0] ?? headers?.Authorization?.[0];
  if (typeof value !== 'string' || !value.startsWith('Bearer ')) return;
  const token = value.slice(7);
  const match = token.match(tokenPattern);
  if (!match) return;
  const row = await kvs.get(prefix(match[1])+match[2]);
  if (!row || row.projectId !== match[1] || !timingSafeEqual(digest(token),Buffer.from(row.verifier,'hex'))) return;
  return row;
}

async function userRead(route) {
  const response = await api.asUser().requestJira(route);
  if (!response.ok) throw Error('Check Jira project permissions');
  return response.json();
}

async function settings({context,payload}) {
  const id = String(context.extension?.project?.id);
  if (!context.accountId || !/^\d+$/.test(id)) throw Error('Project required');
  const grants = await userRead(api.route`/rest/api/3/mypermissions?projectId=${id}&permissions=ADMINISTER_PROJECTS`);
  if (grants.permissions?.ADMINISTER_PROJECTS?.havePermission !== true) throw Error('Project administrator required');
  const project = await userRead(api.route`/rest/api/3/project/${id}`);
  if (String(project.id)!==id) throw Error('Project mismatch');
  const base = prefix(id);
  if (payload.action==='test') {
    const token=payload.key.split('.').slice(2).join('.');
    const headers={authorization:['Bearer '+token]};
    const row=await authenticate(headers);
    if (!row || row.projectId!==id) throw Error('Invalid connection');
    const now=new Date().toISOString();
    const result=await require('./index').receive({headers,body:JSON.stringify({
      version:1,reportId:randomBytes(16).toString('hex'),code:'CONNECTION_TEST',count:1,
      service:row.service,environment:'connection-test',jira:{projectKey:project.key},
      firstSeen:now,lastSeen:now,samples:[{operation:'Connection check',message:'Synthetic test from Jira settings'}]
    })});
    const response=JSON.parse(result.body);
    return {status:response.status||String(result.statusCode),issueKey:response.issueKey||null};
  }
  if (payload.action==='revoke') {
    if (!/^[a-f0-9]{24}$/.test(payload.id)) throw Error('Invalid key ID');
    await kvs.delete(base+payload.id);
    await kvs.delete('health-'+base+payload.id);
    return {ok:true};
  }
  const types = (await userRead(api.route`/rest/api/3/project/${id}/statuses`)).filter(t=>!t.subtask);
  if (payload.action==='list') {
    const rows={results:[]};
    let cursor;
    do {
      const query=kvs.query().where('key',WhereConditions.beginsWith(base)).limit(20);
      const page=await (cursor?query.cursor(cursor):query).getMany();
      rows.results.push(...page.results);
      cursor=page.nextCursor;
    } while(cursor);
    const keys = await Promise.all(rows.results.map(async ({key,value})=>({
      id:value.id,service:value.service,created:value.created,ai:value.ai,issueType:value.issueType,
      health:await kvs.get('health-'+key)
    })));
    return {project:project.key,types,keys};
  }
  const {service,issueType,fixed,ai}=payload;
  const type = types.find(t=>t.name===issueType);
  if (payload.action!=='create' || typeof service!=='string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(service) ||
      !type || !Array.isArray(fixed) || !fixed.length || !fixed.every(x=>type.statuses.some(s=>s.id===x))) throw Error('Check service, type and fixed statuses');
  const endpoint = await api.webTrigger.getUrl('failure-receiver');
  const keyId = randomBytes(12).toString('hex');
  const token = id+'-'+keyId+'.'+randomBytes(32).toString('base64url');
  const row = {id:keyId,projectId:id,project:project.key,service,issueType,fixed,ai:ai===true,
    created:new Date().toISOString(),verifier:digest(token).toString('hex')};
  await kvs.set(base+keyId,row,{keyPolicy:'FAIL_IF_EXISTS'});
  return {key:'fm1.'+Buffer.from(endpoint).toString('base64url')+'.'+token};
}
module.exports={settings,authenticate,prefix};
