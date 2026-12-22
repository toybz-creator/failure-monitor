import type { Metadata } from 'next';
import { directInstallUrl, marketplaceUrl } from '../links';
import './docs.css';

export const metadata: Metadata = {
  title: 'Setup and API documentation | Failure Monitor for Jira',
  description: 'Install Failure Monitor for Jira, connect a project, configure the Node.js SDK and explore its API.',
};

const sections = [
  ['overview', 'Overview'], ['jira', 'Connect Jira'], ['install', 'Install the SDK'],
  ['initialize', 'Initialize'], ['capture', 'Capture failures'], ['api', 'API reference'],
  ['options', 'Configuration'], ['delivery', 'Delivery and security'], ['troubleshooting', 'Troubleshooting'],
];

const initialize = `import { failureMonitor } from '@toybz/failure-monitor';

failureMonitor.init({
  service: 'payments-api',
  environment: process.env.NODE_ENV || 'development',
  apiKey: process.env.FAILURE_MONITOR_API_KEY,
  defaults: {
    threshold: { count: 3, window: '10m' }
  },
  onReportingError: error => console.warn('Report delivery failed', error.message)
});`;

const capture = `const paymentFailure = failureMonitor.track({
  code: 'PAYMENT_ERROR',
  threshold: { count: 3, window: '10m' },
  jira: { issueType: 'Bug', priority: 'High', labels: ['payments'] },
  owner: { accountId: 'your-jira-account-id' }
});

async function reconcile(job) {
  try {
    return await paymentProvider.reconcile(job);
  } catch (error) {
    await paymentFailure.capture(error, {
      operation: 'reconcile-payments',
      type: 'background_job',
      executionId: String(job.id)
    });
    throw error;
  }
}`;

const api = [
  ['failureMonitor.init(config)', 'Initialize once per process before registering codes. Repeating the same configuration is safe. Conflicting initialization throws.'],
  ['failureMonitor.track(definition)', 'Register a failure code and return a handle with capture(error, context). An identical registration reuses the handle. Conflicting settings throw.'],
  ['handle.capture(error, context?)', 'Record a failure through the registered handle. Returns a promise.'],
  ['failureMonitor.capture(code, error, context?)', 'Record a failure by its previously registered code. Unknown codes throw. Returns a promise.'],
  ['failureMonitor.flush()', 'Wait for deliveries already in progress. It does not force a report below threshold.'],
  ['createFailureMonitor()', 'Create an independent monitor instance. Initialize it before registering codes.'],
  ['duration(window)', 'Convert a duration such as 10m to milliseconds. Invalid or nonpositive durations throw.'],
  ['sanitize(value)', 'Redact common credential and email patterns and truncate the result to 500 characters. Review sensitive data before capture.'],
];

const options = [
  ['service / environment / apiKey', 'Required at initialization. The connection key identifies the Jira project and Forge endpoint. Keep it in server-side secret storage.'],
  ['defaults.threshold', 'Default count and window for tracks. Defaults to 10 failures in 30 minutes. Count must be 1–10,000 and the window a positive number followed by ms, s, m or h.'],
  ['code', 'Required for a track. Start with an uppercase letter and use up to 80 uppercase letters, digits, hyphens or underscores.'],
  ['jira', 'Set optional issueType, priority and labels. Use values supported by the connected Jira project. A track replaces the default label list.'],
  ['owner', 'Set accountId to an assignable Jira account. A failed assignment check can leave the issue without the requested owner.'],
  ['lifecycle', 'Optional fixedStatusIds contains Jira status IDs as strings. The supported onRecurrence value is create_issue.'],
  ['appName / showLabels', 'Optional display name up to 40 characters. Set showLabels to false to omit issue labels.'],
  ['onReportingError', 'Optional callback for delivery errors. Avoid logging keys or raw reports.'],
  ['context', 'Optional operation, type and executionId describe the work. Reuse an execution ID for retries that should count once.'],
];

const issues = [
  ['No issue appeared', 'Check the threshold, time window and distinct execution IDs in the same process. Search Jira for an active issue with the same code.'],
  ['401 or 403', 'Check the connection key and ask a project administrator whether it was revoked.'],
  ['400', 'Check the issue type, priority, labels and status settings against the Jira project.'],
  ['429', 'The project can create up to 10 issues per minute. Wait a minute before retrying.'],
  ['409 or 503', 'Search Jira for an existing issue before retrying. Contact support with the time, code and HTTP status if the error persists.'],
  ['Missing assignee or board issue', 'Check assignment permissions, board filters, sprint membership and status mapping.'],
];

function Table({ rows }: { rows: string[][] }) {
  return <div className="docs-table"><table><tbody>{rows.map(([name, description]) =>
    <tr key={name}><th scope="row"><code>{name}</code></th><td>{description}</td></tr>
  )}</tbody></table></div>;
}

export default function Documentation() {
  return <div className="docs-page">
    <div className="docs-top"><a href="/">Failure Monitor</a><a href="/">Back to homepage</a></div>
    <div className="docs-shell">
      <aside className="docs-sidebar"><strong>Documentation</strong>
        <nav aria-label="Documentation sections">{sections.map(([id, label]) => <a key={id} href={'#' + id}>{label}</a>)}</nav>
      </aside>
      <main className="docs-content">
        <div className="docs-eyebrow">DEVELOPER DOCUMENTATION</div>
        <h1>Setup and API reference</h1>
        <p className="docs-lead">Connect Jira Cloud, install the Node.js SDK and turn recurring failures into actionable investigations.</p>
        <section id="overview"><h2>Overview</h2>
          <p>The SDK counts distinct failed executions per code in a Node.js process. When a threshold is reached, it reports to the connected Forge app. Jira reuses an active investigation for the same service, environment and code. A new qualifying episode after a fix can create a new issue.</p>
          <p>Before starting, you need a Jira Cloud site, a project, a site administrator to install the app, a project administrator to connect it, and Node.js 22 or newer.</p>
        </section>
        <section id="jira"><h2>Connect Jira</h2>
          <ol><li>Check the <a href={marketplaceUrl}>Atlassian Marketplace listing</a> for availability. If direct distribution is enabled, use the <a href={directInstallUrl}>direct installation link</a>. Marketplace submission can disable direct installation.</li>
          <li>After installation, open Get started or Project settings → Apps → Failure Monitor. Select the project you administer.</li>
          <li>Choose Generate API key. Advanced settings allow a suggested issue type and fixed statuses. Copy the key immediately and store it in your server’s secret environment.</li>
          <li>Use Send test report to Jira to verify delivery. This can create a real Jira issue, so use a test project when appropriate.</li></ol>
        </section>
        <section id="install"><h2>Install the SDK</h2>
          <p>Run this in your application directory.</p>
          <pre><code>npm install @toybz/failure-monitor</code></pre>
          <p>Set the connection key in your server environment. The key includes the Forge endpoint and project connection. Keep it out of Git, logs and browser code.</p>
          <pre><code>FAILURE_MONITOR_API_KEY=your-connection-key</code></pre>
        </section>
        <section id="initialize"><h2>Initialize</h2>
          <p>Initialize the SDK at process startup before registering any failure codes. Set the environment to distinguish staging from production.</p>
          <pre><code>{initialize}</code></pre>
        </section>
        <section id="capture"><h2>Capture failures</h2>
          <p>Register a code in your service and capture errors at the point of failure. Replace paymentProvider with your integration. Three distinct failed jobs in ten minutes qualify for a report.</p>
          <pre><code>{capture}</code></pre>
          <p>You can also call <code>failureMonitor.capture('PAYMENT_ERROR', error, context)</code> after registering the code. Give each independent execution a unique ID and reuse it for retries.</p>
          <p>For an Express integration, see the <a href="https://github.com/toybz-creator/failure-monitor/tree/main/examples/express">complete example</a>.</p>
        </section>
        <section id="api"><h2>API reference</h2><Table rows={api} /></section>
        <section id="options"><h2>Configuration and context</h2><Table rows={options} /></section>
        <section id="delivery"><h2>Delivery and security</h2>
          <p>Counts live in memory per process and reset on restart. Separate workers do not share counts. A qualifying capture can wait up to ten seconds for delivery. Failed reports can be retried on a later qualifying capture. There is no persistent delivery queue.</p>
          <p>Use separate connections for each project and service. Rotate keys by generating a replacement, updating the service, verifying delivery and revoking the old key. Revoke suspected leaked keys immediately.</p>
          <p>Jira permissions determine who can view issues. Error samples may appear in Jira. Sanitization covers common patterns, so keep customer data and custom secrets out of error messages.</p>
          <p>While an issue is active, reports reuse it. Reports containing only failures from before a fix are suppressed. A full threshold after the fix can create and link a new issue.</p>
        </section>
        <section id="troubleshooting"><h2>Troubleshooting</h2><Table rows={issues} />
          <p>For help, share the time, failure code and HTTP status with <a href="https://github.com/toybz-creator/failure-monitor/issues">support</a>. Omit keys and raw error payloads.</p>
          <p>Read the <a href="https://github.com/toybz-creator/failure-monitor/blob/main/docs/privacy.md">data handling guide</a> and <a href="https://www.npmjs.com/package/@toybz/failure-monitor">npm package</a>.</p>
        </section>
      </main>
    </div>
  </div>;
}
