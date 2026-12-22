import sdk = require('@toybz/failure-monitor');
sdk.failureMonitor.init({
  service: 'payments', environment: 'test', endpoint: 'https://example.test', apiKey: 'test'
});
