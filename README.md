# Failure Monitor

Group recurring application failures into actionable Jira investigations. The Node.js SDK qualifies repeated failures and the Forge app checks Jira for an active issue before creating a new one.

```mermaid
flowchart LR
  A[Application SDK] -->|Qualified report| B[Forge receiver]
  B --> C{Active Jira issue?}
  C -->|Yes| D[Reuse issue]
  C -->|No, fresh episode| E[Draft and create issue]
  E --> F[Jira]
```

## Install the SDK

```sh
npm install @toybz/failure-monitor
```

Initialize once during application startup.

```js
const { monitor } = require('@toybz/failure-monitor');

monitor.init({
  service: 'payments-api',
  environment: 'production',
  endpoint: process.env.FAILURE_MONITOR_URL,
  apiKey: process.env.FAILURE_MONITOR_API_KEY,
  defaults: {
    threshold: { count: 10, window: '30m' },
    jira: { projectKey: 'PAY', issueType: 'Bug', labels: ['failures'] }
  },
  onReportingError: error => console.warn('Failure report delivery failed', error.message)
});
```

Register a code in your feature module and capture failures in the error handler.

```js
const { monitor } = require('@toybz/failure-monitor');
const paymentFailure = monitor.track({
  code: 'PAYMENT_ERROR',
  // Optional Jira account ID
  owner: { accountId: 'your-jira-account-id' }
});

async function reconcileJob(job) {
  try {
    await reconcilePayments();
  } catch (error) {
    await paymentFailure.capture(error, {
      operation: 'reconcile-payments',
      type: 'background_job',
      executionId: String(job.id)
    });
    throw error;
  }
}
```

Initialize the singleton before importing modules that register tracks. A code groups different causes such as timeouts and HTTP errors. Thresholds count distinct execution IDs within the configured window. Counters are local to each Node process and reset on restart. Multiple workers do not share counts. Delivery errors are passed to the optional callback and do not replace the application error.

## Jira lifecycle

Configure `JIRA_FIXED_STATUS_IDS` in Forge to identify fixed statuses. Active issues are reused. A new report whose first occurrence follows entry into a fixed status creates a linked issue. Without configured IDs, the Jira Done category and resolution date are used. An optional `lifecycle.fixedStatusIds` on a track can select from the administrator's configured IDs.

The receiver verifies an optional owner against Jira assignability. If verification fails it creates the issue without that assignee and returns a warning. Native Jira labels have no individual color setting in the issue API. The description uses orange and red text for the monitor and code.

## Repository

- `packages/failure-monitor` contains the published SDK and tests.
- `apps/failure-monitor-forge` contains the Jira Forge receiver.
- `apps/failure-monitor-website` contains the static product website and local interactive demo.

Run `npm ci` and `npm test` from the root. Run `npm run website` for the website or `npm run website:build` for its static export. The website demo uses synthetic data.

## Forge setup

Install dependencies in `apps/failure-monitor-forge`, install the Atlassian Forge CLI, and run `forge register` to register your own app. The manifest intentionally has no app ID. Configure `MONITOR_TOKEN`, `JIRA_PROJECT_KEY`, and optional `JIRA_ISSUE_TYPE`, `JIRA_FIXED_STATUS_IDS`, `JIRA_ALLOWED_ISSUE_TYPES`, and `JIRA_ALLOWED_PRIORITIES` with Forge variables. Store the token as a secret. Deploy and install on an authorized Jira site, then create a web trigger URL for your installation. Supply that URL and the matching token to the SDK through environment variables.

Optional AI drafting uses `ENABLE_AI=true` and `FORGE_LLM_MODEL` set to a model available to your Forge app. The receiver falls back to its evidence template when drafting is unavailable. AI usage can incur charges.

The receiver uses one token and project per deployment. Before supporting multiple independent customers, implement per-installation credentials and configuration. Jira permissions and required fields vary by project. The receiver retains a storage lock after an uncertain issue creation. Inspect Jira and the stored fingerprint before manually recovering the lock to avoid duplicates.

## Security

Keep credentials in environment variables or a secret manager. Never commit trigger URLs or tokens. The SDK redacts common credential patterns and email addresses from captured messages, but applications should avoid sending sensitive data in errors. Review the report contents and Jira permissions for your deployment.

## License

MIT. See [LICENSE](LICENSE).
