import { setTimeout as delay } from 'node:timers/promises';
import { setup } from './setup-db.mjs';
import { pool } from '../server/db.js';
import { app } from '../server/index.js';

const maxAttempts = Number(process.env.DB_WAIT_ATTEMPTS || 20);
const retryMs = Number(process.env.DB_WAIT_INTERVAL_MS || 2000);

async function waitAndSetup() {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await setup();
      return;
    } catch (error) {
      const transient = ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR'].includes(error?.code);
      if (!transient || attempt === maxAttempts) throw error;
      console.log(`Menunggu MySQL siap (${attempt}/${maxAttempts})...`);
      await delay(retryMs);
    }
  }
}

await waitAndSetup();

const port = Number(process.env.API_PORT || 3001);
const host = process.env.HOST || '0.0.0.0';
const server = app.listen(port, host, () => {
  console.log(`Aplikasi berjalan di http://${host}:${port}`);
});

async function shutdown(signal) {
  console.log(`Menerima ${signal}, menutup server...`);
  server.close(async () => {
    await pool.end().catch(() => {});
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
