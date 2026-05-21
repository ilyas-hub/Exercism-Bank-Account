require('dotenv').config();
const express = require('express');
const BankAccount = require('./bank-account');
const { pool } = BankAccount;

const app = express();
app.use(express.json());

// Build a BankAccount bound to an existing id. Used by every route except
// POST /accounts (which calls open() to create a new row).
function attach(idStr) {
  const id = Number.parseInt(idStr, 10);
  if (!Number.isInteger(id) || id <= 0) {
    const err = new Error('Invalid account id');
    err.status = 400;
    throw err;
  }
  const acc = new BankAccount();
  acc.id = id;
  return acc;
}

function statusFor(err) {
  if (err.status) return err.status;
  const msg = err.message || '';
  if (msg === 'Account is closed') return 409;
  if (msg === 'Insufficient funds') return 409;
  if (msg.startsWith('Amount must be')) return 400;
  return 500;
}

app.get('/health', (req, res) => res.json({ ok: true }));

app.post('/accounts', async (req, res) => {
  const acc = new BankAccount();
  await acc.open();
  res.status(201).json({ id: acc.id });
});

app.get('/accounts/:id/balance', async (req, res) => {
  const acc = attach(req.params.id);
  const balance = await acc.getBalance();
  res.json({ id: acc.id, balance });
});

app.post('/accounts/:id/deposit', async (req, res) => {
  const { amount } = req.body || {};
  if (typeof amount !== 'number') {
    return res.status(400).json({ error: 'Body must include numeric "amount"' });
  }
  const acc = attach(req.params.id);
  const balance = await acc.deposit(amount);
  res.json({ id: acc.id, balance });
});

app.post('/accounts/:id/withdraw', async (req, res) => {
  const { amount } = req.body || {};
  if (typeof amount !== 'number') {
    return res.status(400).json({ error: 'Body must include numeric "amount"' });
  }
  const acc = attach(req.params.id);
  const balance = await acc.withdraw(amount);
  res.json({ id: acc.id, balance });
});

app.delete('/accounts/:id', async (req, res) => {
  const acc = attach(req.params.id);
  await acc.close();
  res.status(204).end();
});

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, next) => {
  const status = statusFor(err);
  if (status >= 500) {
    console.error('Unhandled error:', err);
  }
  res.status(status).json({ error: err.message || 'Internal server error' });
});

const PORT = Number(process.env.PORT) || 3000;

if (require.main === module) {
  const server = app.listen(PORT, () => {
    console.log(`Bank API listening on http://localhost:${PORT}`);
  });

  const shutdown = (signal) => {
    console.log(`\n${signal} received, shutting down...`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = app;
