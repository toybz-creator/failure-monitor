import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

test('Express failures qualify and send one report to the receiver', async () => {
  const reports = [];
  const receiver = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    reports.push({ authorization: req.headers.authorization, body: JSON.parse(body) });
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end('{"status":"issue_created"}');
  });
  receiver.listen(0, '127.0.0.1');
  await once(receiver, 'listening');
  const portFinder = createNetServer();
  portFinder.listen(0, '127.0.0.1');
  await once(portFinder, 'listening');
  const port = portFinder.address().port;
  await new Promise(resolve => portFinder.close(resolve));
  const app = spawn(process.execPath, ['src/app.js'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...process.env, PORT: String(port), NODE_ENV: 'test',
      FAILURE_MONITOR_URL: 'http://127.0.0.1:' + receiver.address().port,
      FAILURE_MONITOR_API_KEY: 'test-token', JIRA_PROJECT_KEY: 'PAY'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try {
    await Promise.race([
      once(app.stdout, 'data'),
      once(app, 'exit').then(() => { throw new Error('Express exited before listening'); })
    ]);
    for (const cause of ['timeout', 'forbidden', 'server']) {
      const response = await fetch('http://127.0.0.1:' + port + '/demo/payments/reconcile', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cause })
      });
      assert.equal(response.status, 500);
    }
    assert.equal(reports.length, 1);
    assert.equal(reports[0].authorization, 'Bearer test-token');
    assert.equal(reports[0].body.code, 'PAYMENT_ERROR');
    assert.equal(reports[0].body.count, 3);
    assert.equal(reports[0].body.samples.length, 3);
    assert.equal(reports[0].body.jira.projectKey, 'PAY');
  } finally {
    app.kill();
    await new Promise(resolve => receiver.close(resolve));
  }
});
