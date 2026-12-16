/* Work-time tracking upgrade: jobs.break_seconds + jobs.break_started_at
   (active work = elapsed - breaks; timer pauses while break_started_at set).
   Idempotent: safe on local + live. */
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
    const addCol = async (table, colDef, name) => {
      const [rows] = await conn.query(
        `SELECT COUNT(*) AS n FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
        [table, name]
      );
      if (!rows[0].n) {
        await conn.query(`ALTER TABLE ${table} ADD COLUMN ${colDef}`);
        console.log(`[${label}] ${table}.${name} added`);
      } else {
        console.log(`[${label}] ${table}.${name} ok`);
      }
    };

    await addCol('jobs', 'break_seconds INT NOT NULL DEFAULT 0 AFTER started_at', 'break_seconds');
    await addCol('jobs', 'break_started_at DATETIME NULL AFTER break_seconds', 'break_started_at');
  } finally {
    await conn.end();
  }
}

(async () => {
  const which = process.argv[2] || 'both';
  if (which === 'local' || which === 'both') await upgrade(LOCAL, 'local');
  if (which === 'remote' || which === 'both') await upgrade(REMOTE, 'live');
  console.log('done');
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
