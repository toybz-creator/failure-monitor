import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { failureMonitor, createFailureMonitor, monitor, sanitize } from '@toybz/failure-monitor';

const require = createRequire(import.meta.url);
test('ES modules and CommonJS share the same singleton', () => {
  const common = require('@toybz/failure-monitor');
  assert.equal(failureMonitor, common.failureMonitor);
  assert.equal(monitor, failureMonitor);
  assert.equal(createFailureMonitor, common.createFailureMonitor);
  assert.notEqual(createFailureMonitor(), failureMonitor);
});
test('managed keys resolve only approved Forge URLs and reject project overrides',async()=>{
  const make=url=>'fm1.'+Buffer.from(url).toString('base64url')+'.123-'+'a'.repeat(24)+'.'+'b'.repeat(43);
  const config={service:'payments',environment:'test',defaults:{jira:{projectKey:'PAY'},threshold:{count:1,window:'1m'}}};
  for(const url of ['https://evil.example/public/path','http://x.webtrigger.atlassian.app/public/path','https://x.webtrigger.atlassian.app.evil.com/public/path']){
    assert.throws(()=>createFailureMonitor().init({...config,apiKey:make(url)}));
  }
  const endpoint='https://demo.hello.atlassian-dev.net/x1/test';
  let request;
  const sdk=createFailureMonitor({send:async(url,options)=>{ request={url,options};return {ok:true}; }});
  sdk.init({...config,apiKey:make(endpoint)});
  assert.throws(()=>sdk.track({code:'FAIL',jira:{projectKey:'OTHER'}}));
  await sdk.track({code:'FAIL'}).capture(Error('timeout'));
  assert.equal(request.url,endpoint);
  assert.equal(request.options.redirect,'error');
  assert.ok(!request.options.body.includes('fm1.'));
});

test('redacts managed credentials even without a label', () => {
  const key = 'fm1.fake.123-' + 'a'.repeat(24) + '.' + 'b'.repeat(43);
  assert.equal(sanitize('failed ' + key), 'failed [redacted]');
});
