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
test('AI and fallback share evidence and colored labels',()=>{
  const r={code:'PAYMENT_ERROR',service:'pay',environment:'prod',count:3,firstSeen:'a',lastSeen:'b',samples:[{message:'timeout'}]};
  for(const draft of [null,'Generated summary']) {
    const doc=JSON.stringify(description(r,draft));
    assert.ok(doc.includes('timeout'));
    assert.ok(doc.includes('#ff8b00'));
    assert.ok(doc.includes('#de350b'));
  }
});
