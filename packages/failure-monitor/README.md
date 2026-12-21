# @toybz/failure-monitor

A Node.js SDK for grouping recurring failures and sending qualified reports to the Failure Monitor Jira Forge receiver.

```sh
npm install @toybz/failure-monitor
```

```js
const { monitor } = require('@toybz/failure-monitor');

monitor.init({
  service: 'payments-api',
  environment: 'production',
  endpoint: process.env.FAILURE_MONITOR_URL,
  apiKey: process.env.FAILURE_MONITOR_API_KEY,
  defaults: {
    threshold: { count: 10, window: '30m' },
    jira: { projectKey: 'PAY', issueType: 'Bug' }
  }
});

const failure = monitor.track({ code: 'PAYMENT_ERROR' });

async function runJob(job) {
  try {
    await reconcilePayments();
  } catch (error) {
    await failure.capture(error, {
      operation: 'reconcile-payments',
      type: 'background_job',
      executionId: String(job.id)
    });
    throw error;
  }
}
```

Initialize the exported singleton before registering tracks in other modules. Optional track fields include `threshold`, `jira`, `owner: { accountId }`, and `lifecycle: { fixedStatusIds }`. Fixed status overrides must be approved in the Forge app configuration. Counters are local to each Node process. The receiver and setup guide are in the [GitHub repository](https://github.com/toybz-creator/failure-monitor).

Requires Node.js 22 or newer. MIT licensed.
