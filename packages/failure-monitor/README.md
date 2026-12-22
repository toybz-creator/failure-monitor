# Failure Monitor for Jira

When a payment provider times out once, a retry might be enough. When it fails three times in ten minutes, your team may need to investigate. Failure Monitor groups those failures and opens a Jira issue with the affected operation, time range and error samples.

[SDK on npm](https://www.npmjs.com/package/@toybz/failure-monitor) · [Source on GitHub](https://github.com/toybz-creator/failure-monitor)

## How it works

1. Your Jira administrator connects a project to Failure Monitor.
2. A developer registers a failure code, such as `PAYMENT_ERROR`, and a threshold in the service.
3. The SDK counts distinct failed executions. Once the threshold is reached, it sends a report to the connected Jira app.
4. Failure Monitor checks whether the same service, environment and error code already have an active issue in that project. It updates the existing issue or creates a new one.


## What you need

- A Jira Cloud site and a project where you want issues to appear.
- A Jira site administrator to install the app and a project administrator to connect the project. If your team already has a connection key, skip to step 2.
- A Node.js 22 or newer service and a secure place to store application secrets.

## 1. Connect your Jira project

**Site administrator** — [Install Failure Monitor for Jira](https://developer.atlassian.com/console/install/7eb2ae95-584d-4363-ab4f-c75f16005955?signature=AYABeGeUPNeXZbkq%2FKpwNmGkWnkAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbQzG9DF%2F3Ya3AX7mdMYLAQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDNidTCPqmDly%2FKf8QQIBEIA7A8HYzGWNo91AIL%2B6yNKQDmEn39e%2FM2L0OBOLfvjBq3eAK0RErNtusGMy%2BtkGfcOEavQ8yK2M8zw%2BU%2FcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGHaswS6aFuT9yX9AL%2BbFxjAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMJAJ%2FBH9UhwCGPf6bAgEQgDue9VNCLKZz0pMVSaGyMy4LCyejgbcY8tufPNSrm%2B0lAN6yIYImWrKMLePvJ60g1ykAiuywHwoFx4ZYFgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaCjmsJo3lc7rjMQXiwwTL4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyN5vgskpvQtGs8SrQCARCAO6GtNKRUo5MMuNGcSc720pbh0%2Bj1ANeb7w2e8XOIZ74vzscOI%2BXH%2F2xwYtCqblvLPmbCp96Mw9vc8E8UAgAAAAAMAAAQAAAAAAAAAAAAAAAAAJP6kyrwCeMlYttnp3UrCAz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJyhnzIcrh7WxYiR7e7J%2B0RnqGZfPLarbHvoCd7QbsXm2GMN8eb8zeNZ5%2FFCLPq8wo7C1gNFpe9zsftalKePGlxQpI%3D&product=jira). Choose **Get app**. Select the correct Jira site, review the requested permissions and install the app.

**Project administrator** — Open the target project, then choose **Space settings → Apps → Failure Monitor**.

1. Enter the service name (for example, `payments-api`) and confirm the project key. For example, if your issues look like `PAY-123`, the project key is `PAY`.
2. Select an issue type the project supports. Choose the statuses that mean the problem has been fixed. Most teams select **Done**. Leave In Progress out if you want reports to keep updating an issue during investigation.
3. Choose whether to enable Forge AI summaries for this service, then select **Create connection**.
4. Copy the connection key into your team's secret manager or environment variable. Give the developer access to that secret and share the project key and service name. The key is shown only once.
5. To check Jira permissions before integrating the SDK, choose **Send test report to Jira** and **Confirm test issue**. This creates a real test issue or returns its existing key. Select **Hide key** after saving the secret.


## 2. Install the SDK and add your credentials

Run this in your Express application's directory.

```sh
npm install @toybz/failure-monitor
```

Add these two values to your server's environment variables. Replace the placeholders with the values from step 1.

```dotenv
FAILURE_MONITOR_API_KEY=your-connection-key
JIRA_PROJECT_KEY=PAY
```

The connection key tells the SDK where to send reports and authenticates the service. The project key confirms the destination. You can share a project key with teammates. Keep the connection key private and out of Git, logs and browser code.

## 3. Initialize Failure Monitor when Express starts

In `src/app.js`, initialize the SDK before registering your routes. This example uses Express 5 and assumes your application loads its environment variables at startup.

```js
import express from 'express';
import { failureMonitor } from '@toybz/failure-monitor';
import { registerPaymentService } from './services/payments.js';

const app = express();

failureMonitor.init({
  service: 'payments-api',
  environment: process.env.NODE_ENV || 'development',
  apiKey: process.env.FAILURE_MONITOR_API_KEY,
  defaults: {
    jira: { projectKey: process.env.JIRA_PROJECT_KEY },
    threshold: { count: 3, window: '10m' }
  },
  onReportingError: error => console.warn('Failure report delivery failed', error.message)
});

const reconcilePayments = registerPaymentService();

app.post('/payments/reconcile', async (req, res) => {
  await reconcilePayments();
  res.sendStatus(204);
});

app.listen(3000);
```

Use the service name you registered in Jira. Set the environment correctly so staging and production failures stay separate. If you already have a payment route, keep your existing authentication and error handling.

## 4. Capture failures in your payment service

In `src/services/payments.js`, replace the provider import with your existing payment integration.

```js
import { randomUUID } from 'node:crypto';
import { failureMonitor } from '@toybz/failure-monitor';
import { paymentProvider } from '../providers/payments.js';

export function registerPaymentService() {
  const paymentFailure = failureMonitor.track({ code: 'PAYMENT_ERROR' });

  return async function reconcilePayments(executionId = randomUUID()) {
    try {
      return await paymentProvider.reconcile();
    } catch (error) {
      await paymentFailure.capture(error, {
        operation: 'reconcile-payments',
        type: 'request',
        executionId
      });
      throw error;
    }
  };
}
```

Both files import the same SDK instance. Calling the registration function after `init()` ensures the settings are available when the service registers its code. Rethrowing the original error lets Express handle the failed request as usual.

For background jobs, pass the job ID as the execution ID and use `background_job` as the type. Reuse the same ID for retries you want counted once. Give each independent execution a different ID.

## 5. Check the resulting Jira issue

Verify the connection in a test project or staging environment. With the settings above, the first two failed executions stay in the service. The third distinct failure within ten minutes triggers a report.

An example issue in a development environment might look like this.

> **PAY-123 · [FAILURE ALERT] PAYMENT-ERROR task is failing recurrently in the payments-api service**
>
> **Observed impact**
> Three failed executions of `reconcile-payments` between 10:02 and 10:09 UTC.
>
> **Failure evidence**
> - 10:02 — Payment provider timed out
> - 10:05 — Payment provider returned HTTP 403
> - 10:09 — Payment provider timed out
>
> **Suggested investigation**
> Check the provider response logs and verify the permissions used by the payment service.

Jira assigns the issue key. After the threshold is reached, the SDK sends subsequent failures as they occur. While the issue is active, the app records the running count in the Jira issue property `failure-monitor-count`. The description stays as originally drafted so your team can edit it. An AI summary, when enabled, is a starting point for investigation. The captured evidence is available even when AI drafting is unavailable.

| When another report qualifies | What happens |
| --- | --- |
| The issue is in To Do or In Progress | The app reuses the active issue |
| The issue was reopened before the next report | The app keeps the investigation on that issue |
| The report includes failures from before the fix | The app suppresses the old report |
| A full threshold of failures occurred after the fix | The app creates a new issue and attempts to link the previous one |

## SDK reference

| Method | When to use it |
| --- | --- |
| `failureMonitor.init(config)` | Once per process, before registering any codes |
| `failureMonitor.track(definition)` | Register a code and receive a capture handle. Conflicting registrations for the same code throw an error |
| `handle.capture(error, context)` | Record a failure through the handle returned by track |
| `failureMonitor.capture(code, error, context)` | Record an error by its previously registered code |
| `await failureMonitor.flush()` | Wait for deliveries already in progress during shutdown. This does not force a report below threshold |
| `createFailureMonitor()` | Create an independent instance for a separate connection. Initialize it before use |

### Initialization options

| Option | Meaning |
| --- | --- |
| `service` | Required service name registered in Jira |
| `environment` | Required environment name used to separate reports |
| `apiKey` | Required connection key for this service and project |
| `defaults.jira.projectKey` | Required Jira project key |
| `appName` | Optional display name, up to 40 characters. Defaults to Failure Monitor |
| `showLabels` | Set to `false` to omit all issue labels, including custom labels |
| `defaults.threshold` | Default count and time window. The SDK uses 10 failures in 30 minutes when omitted |
| `defaults.jira` | Project and optional issue fields for your tracks |
| `defaults.owner` | Optional assignee for new issues |
| `defaults.lifecycle` | Optional fixed status settings approved by your project administrator |
| `onReportingError` | Optional callback for delivery errors. Avoid logging credentials or raw reports |

### Customize one failure code

Use this definition in place of the simpler registration in step 4 if your payment workflow needs different settings.

```js
const paymentFailure = failureMonitor.track({
  code: 'PAYMENT_ERROR',
  threshold: { count: 5, window: '15m' },
  jira: { issueType: 'Bug', priority: 'High', labels: ['payments'] },
  owner: { accountId: 'your-jira-account-id' }
});
```

| Setting | How to choose it |
| --- | --- |
| `code` | Required. Start with an uppercase letter and use up to 80 uppercase letters, digits, hyphens or underscores |
| `threshold.count` | An integer from 1 to 10,000 |
| `threshold.window` | A positive whole number followed by ms, s, m or h. Set count and window together |
| `jira.issueType` and `jira.priority` | Match the connection’s issue type. Use a project-supported priority among Highest, High, Medium, Low and Lowest |
| `jira.labels` | Up to 20 labels, each 1–50 letters, digits, hyphens or underscores. A track's list replaces the default list |
| `owner.accountId` | An assignable Jira user's account ID. If verification fails, the project can still receive an issue without that requested owner |
| `lifecycle.fixedStatusIds` | Optional list of approved Jira status IDs as strings. Most teams can use their project settings |
| `lifecycle.onRecurrence` | The supported policy is `create_issue` |

Capture accepts an error and optional context. Use `operation` to name the work, `type` to describe how it runs and `executionId` to identify one attempt or job. The SDK generates an ID if you omit it. Avoid customer data in identifiers.

The SDK also exports `duration(window)` to convert a time window to milliseconds and `sanitize(value)` to redact common credentials and truncate a message to 500 characters.

## Security and delivery

- Use a separate connection for each project and service. To rotate a key, issue a replacement, update your service, confirm delivery and revoke the old key. Revoke a suspected leaked key immediately.
- Jira access follows your project's permission scheme. Review who can read created issues. Teams that need separate visibility should use separate projects with appropriate permissions.
- Error samples may appear in Jira and be used for summaries. Send only safe messages. The SDK filters common credential patterns and email addresses, but custom secrets and personal data can still pass through.
- Counts are held in memory per Node.js process. A restart clears them. Three workers with one failure each will not reach a threshold of three in one worker.
- Awaiting a qualifying capture can add up to ten seconds of delivery time. Failed reports can be retried on a later qualifying capture. The SDK has no persistent delivery queue.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No issue appeared | Check that distinct executions failed in the same process and time window. Search the project for an existing issue with the same code |
| The issue appears in search but is missing from the board | Check board filters, sprint membership and status mapping |
| Reporting returned 401 or 403 | Check the connection key, service name and project key together. Ask a project administrator whether the key was revoked |
| Reporting returned 400 | Check issue type, priority, labels and status settings against the project configuration |
| Reporting returned 429 | The project can create up to 10 issues per minute. Wait a minute before retrying |
| Reporting returned 409 or 503 | Check Jira for an existing issue before retrying. If the error persists, share the time, failure code and HTTP status with support |
| The issue has no requested owner | Confirm the account ID and ask your Jira administrator to check assignment permissions |

When asking for help, omit connection keys, customer details and raw error payloads.

[Express example](https://github.com/toybz-creator/failure-monitor/tree/main/examples/express) · [Support](https://github.com/toybz-creator/failure-monitor/issues) · [Data handling](https://github.com/toybz-creator/failure-monitor/blob/main/docs/privacy.md) · [Terms](https://github.com/toybz-creator/failure-monitor/blob/main/docs/terms.md)
