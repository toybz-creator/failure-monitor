# Failure Monitor

Turn recurring application failures into actionable Jira investigations. Register a meaningful failure code in your application, capture errors as they happen, and let the Forge receiver create or reuse a Jira issue when the threshold is reached.

[GitHub repository](https://github.com/toybz-creator/failure-monitor) · [npm package](https://www.npmjs.com/package/@toybz/failure-monitor)

![Illustrative preview of a Failure Monitor Jira issue](https://raw.githubusercontent.com/toybz-creator/failure-monitor/main/docs/assets/jira-ticket-preview.svg)

The illustration shows the information in a report. Jira's actual rendering depends on your site and issue view.

## How it works

```mermaid
flowchart LR
  A[Express service] -->|Capture failures| B[SDK threshold]
  B -->|Qualified report| C[Forge receiver]
  C --> D{Existing active Jira issue?}
  D -->|Yes| E[Reuse issue]
  D -->|No, new episode| F[Create Jira issue]
```

The SDK groups related causes under a code such as `PAYMENT_ERROR`. The receiver checks the stored Jira issue and its status. An active issue is reused. A fresh episode after the configured fixed status can create a linked issue.

## Prerequisites

- Node.js 22 or newer and npm
- A Jira Cloud site and a project where the Forge app can browse and create issues
- An Atlassian developer account with permission to deploy and install Forge apps on that site
- The Jira project key and, if needed, the status IDs that count as fixed

This guide sets up a development installation for your own Jira site. The receiver currently uses one token and one allowed project per Forge environment. For multiple independent customers, provision per-installation credentials and configuration first.

## 1. Install the SDK

In your Express application, install the SDK and Express if it is not already installed.

```sh
npm install @toybz/failure-monitor express
npm pkg set type=module
```

The package exports an ES module entry point for `import` and a CommonJS entry point for existing `require` applications. The examples use `import`. The exported JavaScript name is `failureMonitor` because a hyphen cannot appear in a JavaScript variable name.

The `type=module` setting applies to the whole application. In an existing CommonJS project, review its module configuration first or use `.mjs` files for the example.

## 2. Set up the Jira Forge app

The SDK sends qualified reports to the Forge app's web trigger. The Forge app owns the Jira permissions and creates issues as the app.

Clone the repository and enter the Forge app directory.

```sh
git clone https://github.com/toybz-creator/failure-monitor.git
cd failure-monitor/apps/failure-monitor-forge
npm ci
npm install -g @forge/cli
forge login
forge register
```

Register your own app when prompted. The checked-in manifest has no app ID so Forge can write the ID for your registration. Follow Atlassian's [Forge getting started guide](https://developer.atlassian.com/platform/forge/getting-started/) if you need a developer site or login credentials.

Set the environment variables for the development environment. Replace `PAY` with your Jira project key.

```sh
forge variables set -e development JIRA_PROJECT_KEY PAY
forge variables set -e development JIRA_ISSUE_TYPE Bug
forge variables set --encrypt -e development MONITOR_TOKEN
```

The last command prompts for a strong, randomly generated secret. Save the same value in your application's secret manager. It is the shared reporting key for this integration. It is separate from an Atlassian API token. Never commit it or put it in browser code.

To treat particular Jira statuses as fixed, set their numeric status IDs. Use IDs from your project's workflow, separated by commas.

```sh
forge variables set -e development JIRA_FIXED_STATUS_IDS 10002
```

The example ID is illustrative. Check your workflow's actual status IDs. If you omit this setting, the receiver uses Jira's Done category and resolution date. A fixed status without a recorded transition time cannot start a new episode.

Deploy and install the app.

```sh
forge deploy -e development
forge install -e development
```

Select your Jira site and Jira when prompted. The app needs permission to browse projects, create issues, and read users when an owner is requested. Check the project's permission scheme and required fields if creation fails.

Create the report endpoint for that installation.

```sh
forge webtrigger create -e development --functionKey receive
```

Select the Jira installation when prompted and copy the URL. Store it securely alongside the token. The Forge web trigger is publicly reachable, and the receiver checks the bearer token. See the [Forge web trigger guide](https://developer.atlassian.com/platform/forge/cli-reference/webtrigger/) and [variable reference](https://developer.atlassian.com/platform/forge/cli-reference/variables-set/).

### Optional AI drafting

The receiver uses a structured code-generated description by default. To enable Forge LLM drafting, configure a model available to your app.

```sh
forge variables set -e development ENABLE_AI true
forge variables set -e development FORGE_LLM_MODEL claude-haiku-5-5
```

Check model availability and Forge usage charges for your environment. The receiver falls back to its template if drafting fails. Forge variables are specific to each environment, so configure them separately when deploying to production.

## 3. Configure your Express application

Create a local `.env` file in your Express project. Keep it out of Git. Use the URL and shared token from the previous step.

```dotenv
FAILURE_MONITOR_URL=https://your-forge-web-trigger
FAILURE_MONITOR_API_KEY=your-shared-secret
JIRA_PROJECT_KEY=PAY
PORT=3000
```

Add `.env` to `.gitignore`. In a deployed application, inject these values through your platform's secret configuration.

### Initialize once

Create `src/config/failure-monitor.js`. This module configures the shared instance before feature modules register their failure codes.

```js
import { failureMonitor } from '@toybz/failure-monitor';

const { FAILURE_MONITOR_URL, FAILURE_MONITOR_API_KEY, JIRA_PROJECT_KEY } = process.env;
if (!FAILURE_MONITOR_URL || !FAILURE_MONITOR_API_KEY || !JIRA_PROJECT_KEY) {
  throw new Error('Set FAILURE_MONITOR_URL, FAILURE_MONITOR_API_KEY and JIRA_PROJECT_KEY');
}

failureMonitor.init({
  service: 'payments-api',
  environment: process.env.NODE_ENV || 'development',
  endpoint: FAILURE_MONITOR_URL,
  apiKey: FAILURE_MONITOR_API_KEY,
  defaults: {
    threshold: { count: 3, window: '10m' },
    jira: { projectKey: JIRA_PROJECT_KEY, issueType: 'Bug', labels: ['payments'] }
  },
  onReportingError: error => console.warn('Failure report delivery failed:', error.message)
});

export { failureMonitor };
```

This configuration qualifies three distinct executions in ten minutes. Use a higher threshold for noisy operations and choose a window that matches the failure rate you want to investigate.

### Register and capture in a service

Create `src/services/payments.js`. Import the configured instance so initialization happens before registration.

```js
import { failureMonitor } from '../config/failure-monitor.js';

const paymentFailure = failureMonitor.track({
  code: 'PAYMENT_ERROR'
});

export async function reconcilePayments({ executionId, cause }) {
  try {
    // Replace these simulated failures with your payment provider call.
    if (cause === 'timeout') throw new Error('Payment provider timed out');
    if (cause === 'forbidden') throw new Error('Payment provider returned HTTP 403');
    if (cause === 'server') throw new Error('Payment provider returned HTTP 500');
    return { reconciled: true };
  } catch (error) {
    await paymentFailure.capture(error, {
      operation: 'reconcile-payments',
      type: 'request',
      executionId
    });
    throw error;
  }
}
```

The same code groups timeouts and HTTP failures for investigation. The original error is rethrown after capture. Delivery failures go to `onReportingError` and do not replace the application error.

### Run the local demonstration

Create `src/app.js`.

```js
import express from 'express';
import { randomUUID } from 'node:crypto';
import { reconcilePayments } from './services/payments.js';

const app = express();
app.use(express.json());

app.post('/demo/payments/reconcile', async (req, res) => {
  const cause = req.body?.cause || 'timeout';
  if (!['timeout', 'forbidden', 'server', 'success'].includes(cause)) {
    return res.status(400).json({ error: 'Unsupported demo cause' });
  }
  try {
    const result = await reconcilePayments({ executionId: randomUUID(), cause });
    res.json(result);
  } catch {
    res.status(500).json({ error: 'Payment reconciliation failed' });
  }
});

app.listen(Number(process.env.PORT || 3000), '127.0.0.1');
```

Start the app with the local environment file.

```sh
node --env-file=.env src/app.js
```

In another terminal, send three failures with different causes.

```sh
curl -X POST http://127.0.0.1:3000/demo/payments/reconcile -H 'Content-Type: application/json' -d '{"cause":"timeout"}'
curl -X POST http://127.0.0.1:3000/demo/payments/reconcile -H 'Content-Type: application/json' -d '{"cause":"forbidden"}'
curl -X POST http://127.0.0.1:3000/demo/payments/reconcile -H 'Content-Type: application/json' -d '{"cause":"server"}'
```

Each response is HTTP 500 because this route simulates a failed payment. After the third distinct execution, check the configured Jira project for an issue titled like `[development] payments-api PAYMENT_ERROR recurring failures`. Its description includes the count, time range and evidence. The labels include `failure-monitor` and `failure-PAYMENT_ERROR`.

Send three more failures to see the receiver reuse the active issue. Move it to your configured fixed status and send a fresh set after that transition to create a linked issue. The demo route is for local testing. Remove it from production applications.

The repository also includes a runnable copy in [examples/express](https://github.com/toybz-creator/failure-monitor/tree/main/examples/express). From that directory, copy `.env.example` to `.env`, fill in the values, run `npm ci`, then `npm start`.

## 4. API reference

### `failureMonitor.init(config)`

Initialize the singleton once at startup. Repeated initialization must use the same configuration.

| Option | Type | Description |
| --- | --- | --- |
| `service` | string | Required service name used in grouping and reports |
| `environment` | string | Required environment name such as production |
| `endpoint` | string | Required Forge report web trigger URL |
| `apiKey` | string | Required shared secret matching `MONITOR_TOKEN` |
| `defaults.threshold` | object | Optional count and window for all tracks |
| `defaults.jira` | object | Optional Jira destination and issue fields |
| `defaults.owner` | object | Optional Jira assignee account ID |
| `defaults.lifecycle` | object | Optional fixed status IDs and recurrence policy |
| `onReportingError` | function | Optional callback receiving a delivery error |

### `failureMonitor.track(definition)`

Register a failure code and return a handle with a `capture` method. A track overrides individual default fields.

| Option | Type | Description |
| --- | --- | --- |
| `code` | string | Required uppercase identifier, up to 80 characters, starting with a letter; underscores and digits are allowed |
| `threshold` | object | Optional `count` from 1 to 10000 and `window` such as `30s`, `10m` or `1h` |
| `jira` | object | Optional Jira options described below |
| `owner` | object | Optional `{ accountId: '...' }` for an assignable Jira user |
| `lifecycle` | object | Optional `fixedStatusIds` and `onRecurrence: 'create_issue'` |

The default threshold is 10 failures within 30 minutes. Supported window units are `ms`, `s`, `m` and `h`. A count and window must both be supplied when overriding `threshold`.

### Jira options

| Option | Type | Description |
| --- | --- | --- |
| `projectKey` | string | Jira project key; must match the receiver's `JIRA_PROJECT_KEY` |
| `issueType` | string | Jira issue type name, such as Bug |
| `labels` | string array | Additional labels containing letters, digits, underscores or hyphens |
| `priority` | string | Jira priority name allowed by the receiver's priority allowlist |

Set `JIRA_ALLOWED_ISSUE_TYPES` and `JIRA_ALLOWED_PRIORITIES` in Forge to allow overrides. Without a type allowlist, only `JIRA_ISSUE_TYPE` is allowed. Priority overrides are disabled until an allowlist is configured.

### `failureMonitor.track({ code, ... }).capture(error, context)`

Capture an error through the returned handle. The error may be an Error or another value with a useful message.

| Context field | Type | Description |
| --- | --- | --- |
| `operation` | string | Name of the affected operation |
| `type` | string | Optional execution type, such as request or background_job |
| `executionId` | string | Stable identifier for one execution, used to avoid counting it twice |

If no execution ID is supplied, the SDK generates one for each capture. The SDK also supports `await failureMonitor.capture('PAYMENT_ERROR', error, context)` after registration. Use `await failureMonitor.flush()` to wait for currently pending deliveries during shutdown.

### Overrides and independent instances

```js
import { failureMonitor, createFailureMonitor } from '@toybz/failure-monitor';

const paymentFailure = failureMonitor.track({
  code: 'PAYMENT_PROVIDER_ERROR',
  threshold: { count: 5, window: '15m' },
  jira: { labels: ['payments'] },
  owner: { accountId: 'your-jira-account-id' },
  lifecycle: { fixedStatusIds: ['10002'], onRecurrence: 'create_issue' }
});

// Create a separate instance only when you need an independent configuration.
const otherMonitor = createFailureMonitor();
```

Initialize a separate instance before tracking on it. Status overrides must be included in the administrator's `JIRA_FIXED_STATUS_IDS`. Jira must consider the requested owner assignable to the project. The receiver creates the issue without that owner if verification fails and returns a warning.

## Operational notes

- Counters live in each Node process and reset on restart. Multiple workers do not share counts. Choose thresholds with that limitation in mind.
- Supply a stable execution ID for retries of the same job or request. Different executions should have different IDs.
- The receiver groups by project, service, environment and failure code. The Jira status and stored issue association determine whether a new issue is needed.
- Reports include recent samples and redact common credential patterns and email addresses from captured messages. Avoid passing sensitive values in error messages or operation names.
- The SDK waits up to ten seconds for a report delivery. Failed delivery is retried on a later qualifying capture. Use the error callback for visibility.
- The receiver keeps a storage lock after an uncertain Jira creation. Inspect Jira and the stored fingerprint before manually recovering the lock to avoid duplicate issues.
- Native Jira labels do not have individual colors through the issue API. The description uses orange and red text for the monitor and code.
- The preview above is illustrative. Your Jira workflow, permissions and report rendering can vary.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| No issue appears | Confirm the threshold was met in one process, the endpoint and token match, and the project key is allowed |
| HTTP 401 from the receiver | Check that `FAILURE_MONITOR_API_KEY` matches `MONITOR_TOKEN` for the same Forge environment |
| HTTP 403 | Check that the SDK project key matches `JIRA_PROJECT_KEY` |
| HTTP 400 | Check issue type, labels, priority and fixed status ID allowlists |
| HTTP 409 | Another report is processing or a lock needs recovery after an uncertain creation |
| HTTP 503 | Inspect Forge logs and Jira permissions and required fields before retrying |
| No AI summary | Check `ENABLE_AI`, model availability and Forge logs; the template remains available |
| Owner missing | Check the Jira account ID and project assignment permissions |

Use `forge logs -e development` from the Forge app directory to investigate. Avoid sharing tokens, trigger URLs or raw sensitive logs in issue reports.

## Develop the repository

From the repository root, run `npm ci` and `npm test`. The Forge receiver is in `apps/failure-monitor-forge`, the SDK is in `packages/failure-monitor`, and the product site is in `apps/failure-monitor-website`. Run `npm run website` for the local website or `npm run website:build` for its static export.

The website demo uses synthetic local data. The Forge installation is required for real Jira issue creation.

## License

MIT. See the [license](https://github.com/toybz-creator/failure-monitor/blob/main/LICENSE).
