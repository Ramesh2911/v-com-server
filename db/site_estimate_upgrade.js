/* Site-visit estimate flow upgrade: quotations source/markup columns,
   pending_admin + pending_customer statuses, jobs.site_visited_at,
   estimate_markup_default_percent setting. Idempotent: safe on local + live. */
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

    await addCol('quotations', "source ENUM('vendor_direct','site_visit') NOT NULL DEFAULT 'vendor_direct' AFTER admin_id", 'source');
    await addCol('quotations', 'technician_id INT UNSIGNED NULL AFTER source', 'technician_id');
    await addCol('quotations', 'site_visit_at DATETIME NULL AFTER technician_id', 'site_visit_at');
    await addCol('quotations', 'base_amount DECIMAL(14,2) NULL AFTER total_amount', 'base_amount');
    await addCol('quotations', 'markup_percent DECIMAL(6,2) NOT NULL DEFAULT 0 AFTER base_amount', 'markup_percent');
    await addCol('quotations', 'markup_amount DECIMAL(14,2) NOT NULL DEFAULT 0 AFTER markup_percent', 'markup_amount');
    await addCol('jobs', 'site_visited_at DATETIME NULL AFTER sub_status', 'site_visited_at');

    const [[col]] = await conn.query(
      `SELECT COLUMN_TYPE AS ct FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = 'quotations' AND column_name = 'status'`
    );
    if (col && !col.ct.includes('pending_admin')) {
      await conn.query(
        `ALTER TABLE quotations MODIFY status ENUM('pending_admin','pending_customer','pending','clarification_requested','accepted','rejected','withdrawn') NOT NULL DEFAULT 'pending'`
      );
      console.log(`[${label}] quotations.status enum extended`);
    } else {
      console.log(`[${label}] quotations.status enum ok`);
    }

    const [[ix]] = await conn.query(
      `SELECT COUNT(*) AS n FROM information_schema.statistics
        WHERE table_schema = DATABASE() AND table_name = 'quotations' AND index_name = 'idx_q_tech'`
    );
    if (!ix.n) {
      await conn.query('ALTER TABLE quotations ADD KEY idx_q_tech (technician_id)');
      console.log(`[${label}] idx_q_tech added`);
    } else {
      console.log(`[${label}] idx_q_tech ok`);
    }

    const [[fk]] = await conn.query(
      `SELECT COUNT(*) AS n FROM information_schema.table_constraints
        WHERE table_schema = DATABASE() AND table_name = 'quotations' AND constraint_name = 'fk_q_tech'`
    );
    if (!fk.n) {
      await conn.query(
        'ALTER TABLE quotations ADD CONSTRAINT fk_q_tech FOREIGN KEY (technician_id) REFERENCES technicians(id) ON DELETE SET NULL'
      );
      console.log(`[${label}] fk_q_tech added`);
    } else {
      console.log(`[${label}] fk_q_tech ok`);
    }

    const [[st]] = await conn.query('SELECT id FROM settings WHERE setting_key = ?', ['estimate_markup_default_percent']);
    if (!st) {
      await conn.query(
        'INSERT INTO settings (setting_key, setting_value, setting_group, label) VALUES (?,?,?,?)',
        ['estimate_markup_default_percent', '15', 'quotes', 'Estimate markup default percent (applied before GST)']
      );
      console.log(`[${label}] setting estimate_markup_default_percent seeded`);
    } else {
      console.log(`[${label}] setting estimate_markup_default_percent ok`);
    }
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
