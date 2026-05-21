require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Bank account backed by a single row in the `accounts` table.
// Concurrency is handled with SELECT ... FOR UPDATE so two clients
// can't race on the same balance.
class BankAccount {
  constructor() {
    this.id = null;
  }

  async open() {
    const result = await pool.query(
      'INSERT INTO accounts (balance, is_open) VALUES (0, true) RETURNING id'
    );
    this.id = result.rows[0].id;
    return this.id;
  }

  async close() {
    await this._requireOpen();
    await pool.query('UPDATE accounts SET is_open = false WHERE id = $1', [this.id]);
    this.id = null;
  }

  async deposit(amount) {
    this._validateAmount(amount);
    if (this.id === null) throw new Error('Account is closed');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows } = await client.query(
        'SELECT balance, is_open FROM accounts WHERE id = $1 FOR UPDATE',
        [this.id]
      );

      if (!rows[0] || !rows[0].is_open) {
        throw new Error('Account is closed');
      }

      const newBalance = parseFloat(rows[0].balance) + amount;
      await client.query('UPDATE accounts SET balance = $1 WHERE id = $2', [newBalance, this.id]);

      await client.query('COMMIT');
      return newBalance;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async withdraw(amount) {
    this._validateAmount(amount);
    if (this.id === null) throw new Error('Account is closed');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows } = await client.query(
        'SELECT balance, is_open FROM accounts WHERE id = $1 FOR UPDATE',
        [this.id]
      );

      if (!rows[0] || !rows[0].is_open) {
        throw new Error('Account is closed');
      }

      const current = parseFloat(rows[0].balance);
      if (amount > current) {
        throw new Error('Insufficient funds');
      }

      const newBalance = current - amount;
      await client.query('UPDATE accounts SET balance = $1 WHERE id = $2', [newBalance, this.id]);

      await client.query('COMMIT');
      return newBalance;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getBalance() {
    if (this.id === null) throw new Error('Account is closed');
    const { rows } = await pool.query(
      'SELECT balance, is_open FROM accounts WHERE id = $1',
      [this.id]
    );
    if (!rows[0] || !rows[0].is_open) {
      throw new Error('Account is closed');
    }
    return parseFloat(rows[0].balance);
  }

  _validateAmount(amount) {
    if (typeof amount !== 'number' || Number.isNaN(amount)) {
      throw new Error('Amount must be a number');
    }
    if (amount <= 0) throw new Error('Amount must be positive');
  }

  async _requireOpen() {
    if (this.id === null) throw new Error('Account is closed');
    const { rows } = await pool.query(
      'SELECT is_open FROM accounts WHERE id = $1',
      [this.id]
    );
    if (!rows[0] || !rows[0].is_open) {
      throw new Error('Account is closed');
    }
  }
}

module.exports = BankAccount;
module.exports.pool = pool;
