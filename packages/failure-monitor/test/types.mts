import { failureMonitor, createFailureMonitor, type Config } from '@toybz/failure-monitor';
const config: Config = {
  service: 'payments', environment: 'test', endpoint: 'https://example.test',
  apiKey: 'test', defaults: { threshold: { count: 3, window: '10m' } }
};
failureMonitor.init(config);
void failureMonitor.track({ code: 'PAYMENT_ERROR' }).capture(new Error('timeout'), { executionId: '1' });
createFailureMonitor().init(config);
