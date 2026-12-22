const {test} = require('node:test');
const assert = require('node:assert/strict');
const {fixedStatus,enteredStatus,freshEpisode,lifecycleSettings} = require('../src/lifecycle');
const {description} = require('../src/format');
test('active statuses reuse issues and configured fixed statuses use IDs',()=>{
  const issue={fields:{status:{id:'3',statusCategory:{key:'indeterminate'}}}};
  assert.equal(fixedStatus(issue,['10002']),false);
  issue.fields.status.id='10002';
  assert.equal(fixedStatus(issue,['10002']),true);
});
test('uses latest entry into fixed status and rejects old episodes',()=>{
  const history=[{created:'2026-01-01T10:00:00Z',items:[{field:'status',to:'10002'}]},
    {created:'2026-01-01T12:00:00Z',items:[{field:'status',to:'10002'}]}];
  const time=enteredStatus(history,'10002');
  assert.equal(freshEpisode({firstSeen:'2026-01-01T11:00:00Z'},time),false);
  assert.equal(freshEpisode({firstSeen:'2026-01-01T13:00:00Z'},time),true);
  assert.equal(freshEpisode({firstSeen:'2026-01-01T13:00:00Z'},null),false);
});
test('only administrator approved status overrides are accepted',()=>{
  assert.deepEqual(lifecycleSettings({fixedStatusIds:['10002']},'10002'),['10002']);
  assert.throws(()=>lifecycleSettings({fixedStatusIds:['3']},'10002'));
  assert.throws(()=>lifecycleSettings({fixedStatusIds:[]},'10002'));
});
test('deterministic description uses styled app and code and observed count',()=>{
  const r={appName:'Task Alert',code:'PAYMENT_ERROR',service:'pay',environment:'prod',count:30,
    firstSeen:'2026-01-01T10:00:00Z',lastSeen:'2026-01-01T12:00:00Z',threshold:{window:'30m'}};
  const doc=JSON.stringify(description(r));
  for (const value of ['TASK ALERT','PAYMENT-ERROR','30','120 minutes','#ff8b00','#de350b','#216e4e','#c9378c','strong']) {
    assert.ok(doc.includes(value),value);
  }
});
