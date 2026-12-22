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
