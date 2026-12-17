/* One-off: remove scrap smoke-test rows (keeps demo VSW-2026-90412). Idempotent. */
const mysql = require('mysql2/promise');

const REMOTE = {
  host: 'b4ymerf6b5blcfdyr2ol-mysql.services.clever-cloud.com',
  port: 3306,
  user: 'uzzj8iz17bp2hjzd',
  password: 'JekseWO6p8SIyxGQoJKs',
  database: 'b4ymerf6b5blcfdyr2ol',
};
const LOCAL = { host: 'localhost', user: 'root', password: 'Ramesh@0329', database: 'vcom_db' };

async function clean(label, cfg) {
  const conn = await mysql.createConnection(cfg);
  try {
    const [rq] = await conn.query(`DELETE FROM scrap_requests WHERE request_code <> 'VSW-2026-90412'`);
    const [au] = await conn.query(`DELETE FROM audit_logs WHERE action LIKE 'scrap.%'`);
    const [[c1]] = await conn.query(`SELECT COUNT(*) n FROM scrap_requests`);
    const [[c2]] = await conn.query(`SELECT COUNT(*) n FROM scrap_buyers`);
    const [[demo]] = await conn.query(`SELECT status, assigned_buyer_id FROM scrap_requests WHERE request_code = 'VSW-2026-90412'`);
    console.log(`[${label}] requests deleted=${rq.affectedRows}, audit deleted=${au.affectedRows}; now: requests=${c1.n}, buyers=${c2.n}, demo=${demo ? demo.status + '/buyer' + demo.assigned_buyer_id : 'MISSING'}`);
  } finally {
    await conn.end();
  }
}

(async () => {
  const which = process.argv[2] || 'both';
  if (which === 'local' || which === 'both') await clean('local', LOCAL);
  if (which === 'remote' || which === 'both') await clean('live', REMOTE);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
