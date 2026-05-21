// Quick end-to-end check against the real database.
// Run: node scripts/smoke-test.js

const BankAccount = require('../src/bank-account');
const { pool } = BankAccount;

function check(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }
  console.log(`  ok - ${label} = ${actual}`);
}

async function main() {
  console.log('Bank account smoke test');
  const acc = new BankAccount();

  await acc.open();
  console.log(`  ok - opened account id=${acc.id}`);

  const afterDeposit = await acc.deposit(100);
  check(afterDeposit, 100, 'balance after deposit(100)');

  const afterWithdraw = await acc.withdraw(30);
  check(afterWithdraw, 70, 'balance after withdraw(30)');

  const balance = await acc.getBalance();
  check(balance, 70, 'getBalance');
  console.log(`  Balance: $${balance}`);

  const closedId = acc.id;
  await acc.close();
  check(acc.id, null, 'id after close');

  // Re-attach to confirm the DB-level is_open=false guard fires too.
  acc.id = closedId;
  let threw = false;
  try {
    await acc.deposit(1);
  } catch (err) {
    threw = true;
    check(err.message, 'Account is closed', 'closed-account error message');
  }
  if (!threw) throw new Error('deposit on closed account should have failed');

  console.log('\nSmoke test passed');
}

main()
  .catch((err) => {
    console.error('\nSmoke test FAILED:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
