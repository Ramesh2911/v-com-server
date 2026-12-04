/* Cleanup vendor post smoke/test rows (doc sections 9-15).
   Usage: node db/vendor_posts_cleanup.js local | remote | both */
const mysql = require('mysql2/promise');

const REMOTE = {
  host: 'b4ymerf6b5blcfdyr2ol-mysql.services.clever-cloud.com',
  port: 3306,
  user: 'uzzj8iz17bp2hjzd',
  password: 'JekseWO6p8SIyxGQoJKs',
  database: 'b4ymerf6b5blcfdyr2ol',
};
const LOCAL = { host: 'localhost', user: 'root', password: 'Ramesh@0329', database: 'vcom_db' };

// [table, whereSql, params] — SMK% = smoke marker, Test Store/TEST20 = manual curl test
const TARGETS = [
  ['events', "vendor_id IS NOT NULL AND title LIKE 'SMK%'", []],
  ['vendor_sos_categories', "title LIKE 'SMK%'", []],
  ['vendor_offers', "(store_name LIKE 'SMK%' OR coupon_code LIKE 'SMK%' OR store_name = 'Test Store' OR coupon_code = 'TEST20')", []],
  ['vendor_hr_jobs', "job_title LIKE 'SMK%'", []],
  ['hotel_properties', "vendor_id IS NOT NULL AND name LIKE 'SMK%'", []],
  ['vendor_admissions', "institute_name LIKE 'SMK%'", []],
  ['vendor_legal_services', "title LIKE 'SMK%'", []],
  ['scrap_categories', "vendor_id IS NOT NULL AND name LIKE 'SMK%'", []],
];

async function cleanup(cfg, label) {
  const conn = await mysql.createConnection(cfg);
  try {
    let total = 0;
    for (const [table, where, params] of TARGETS) {
      const [r] = await conn.query(`DELETE FROM \`${table}\` WHERE ${where}`, params);
      if (r.affectedRows) console.log(`[${label}] ${table}: deleted=${r.affectedRows}`);
      total += r.affectedRows;
    }
    console.log(`[${label}] done, total deleted=${total}`);
  } finally {
    await conn.end();
  }
}

(async () => {
  const arg = (process.argv[2] || 'local').toLowerCase();
  if (arg === 'local') await cleanup(LOCAL, 'local');
  else if (arg === 'remote') await cleanup(REMOTE, 'live');
  else if (arg === 'both') { await cleanup(LOCAL, 'local'); await cleanup(REMOTE, 'live'); }
  else { console.error('Usage: node db/vendor_posts_cleanup.js local | remote | both'); process.exit(1); }
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
