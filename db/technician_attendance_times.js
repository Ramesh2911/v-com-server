/* technician_attendance punch in/out upgrade:
   - ADD COLUMN time_in TIME NULL  (punch-in clock time)
   - ADD COLUMN time_out TIME NULL (punch-out clock time)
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
    for (const col of ['time_in', 'time_out']) {
      const [cols] = await conn.query(
        `SELECT COUNT(*) n FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'technician_attendance' AND COLUMN_NAME = ?`,
        [cfg.database, col]
      );
      if (Number(cols[0].n) === 0) {
        await conn.query(`ALTER TABLE technician_attendance ADD COLUMN ${col} TIME NULL`);
        console.log(`[${label}] technician_attendance.${col} added`);
      } else {
        console.log(`[${label}] technician_attendance.${col} already exists - ok`);
      }
    }
    const [chk] = await conn.query(
      `SELECT COLUMN_NAME, COLUMN_TYPE FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'technician_attendance'
          AND COLUMN_NAME IN ('time_in','time_out') ORDER BY ORDINAL_POSITION`,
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
