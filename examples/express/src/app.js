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

// This synthetic route is for local testing. Remove it from production apps.
app.listen(Number(process.env.PORT || 3000), '127.0.0.1', () => {
  console.log('Local payment demo listening on port', process.env.PORT || 3000);
});
