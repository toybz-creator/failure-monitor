import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { failureMonitor, createFailureMonitor, monitor } from '@toybz/failure-monitor';

const require = createRequire(import.meta.url);
test('ES modules and CommonJS share the same singleton', () => {
  const common = require('@toybz/failure-monitor');
  assert.equal(failureMonitor, common.failureMonitor);
  assert.equal(monitor, failureMonitor);
  assert.equal(createFailureMonitor, common.createFailureMonitor);
  assert.notEqual(createFailureMonitor(), failureMonitor);
});
