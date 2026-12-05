/* vendor_offers multi-image upgrade:
   - ADD COLUMN images JSON NULL (after image_url) — gallery array; image_url stays = cover/first.
   Idempotent: safe to run on local + live. */
const mysql = require('mysql2/promise');

const REMOTE = {
  host: 'b4ymerf6b5blcfdyr2ol-mysql.services.clever-cloud.com',
  port: 3306,
  user: 'uzzj8iz17bp2hjzd',
  password: 'JekseWO6p8SIyxGQoJKs',
  database: 'b4ymerf6b5blcfdyr2ol',
};
const LOCAL = { host: 'localhost', user: 'root', password: 'Ramesh@0329', database: 'vcom_db' };

async function upgrade(cfg, label) {
  const conn = await mysql.createConnection(cfg);
  try {
    const [cols] = await conn.query(
      `SELECT COUNT(*) n FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'vendor_offers' AND COLUMN_NAME = 'images'`,
      [cfg.database]
    );
    if (Number(cols[0].n) === 0) {
      await conn.query(`ALTER TABLE vendor_offers ADD COLUMN images JSON NULL AFTER image_url`);
      console.log(`[${label}] vendor_offers.images added`);
    } else {
      console.log(`[${label}] vendor_offers.images already exists — ok`);
    }
    const [chk] = await conn.query(
      `SELECT COLUMN_NAME, COLUMN_TYPE FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'vendor_offers' AND COLUMN_NAME IN ('image_url','images')`,
      [cfg.database]
    );
    console.log(`[${label}] verify:`, JSON.stringify(chk));
  } finally {
    await conn.end();
  }
}

(async () => {
  await upgrade(LOCAL, 'local');
  await upgrade(REMOTE, 'live');
  console.log('done');
  process.exit(0);
})().catch((e) => {
  console.error('FAILED', e);
  process.exit(1);
});
