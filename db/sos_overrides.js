/* SOS per-vendor override upgrade:
   vendor_sos_overrides — per-vendor is_active for MASTER (vendor_id NULL) SOS categories.
   Lets a vendor hide/show a system category for themselves only (base row untouched).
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

const DDL = `
CREATE TABLE IF NOT EXISTS vendor_sos_overrides (
  vendor_id INT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (vendor_id, category_id),
  CONSTRAINT fk_vso_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE,
  CONSTRAINT fk_vso_cat FOREIGN KEY (category_id) REFERENCES vendor_sos_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

async function upgrade(cfg, label) {
  const conn = await mysql.createConnection(cfg);
  try {
    await conn.query(DDL);
    const [chk] = await conn.query(
      `SELECT COUNT(*) n FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'vendor_sos_overrides'`,
      [cfg.database]
    );
    console.log(`[${label}] vendor_sos_overrides exists=${Number(chk[0].n) === 1}`);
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
