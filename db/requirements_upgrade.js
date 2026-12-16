/* Special-services requirements upgrade:
   - job_applications.job_type (full-time / part-time resume submissions)
   - requests.special_instructions (booking remarks)
   - vendors: blacklisted status + 3-strike suspension columns
   - settings: support window 09:00-18:00 (inbound customer care hours)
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

    const ensureSetting = async (key, value, group, lbl) => {
      const [rows] = await conn.query(
        `SELECT COUNT(*) AS n FROM settings WHERE setting_key = ?`,
        [key]
      );
      if (!rows[0].n) {
        await conn.query(
          `INSERT INTO settings (setting_key, setting_value, setting_group, label) VALUES (?, ?, ?, ?)`,
          [key, value, group, lbl]
        );
        console.log(`[${label}] setting ${key} seeded`);
      } else {
        console.log(`[${label}] setting ${key} ok`);
      }
    };

    // 1. HR part-time applications
    await addCol('job_applications', "job_type ENUM('full_time','part_time') NOT NULL DEFAULT 'full_time' AFTER role", 'job_type');

    // 2. Booking special instructions (remarks)
    await addCol('requests', 'special_instructions VARCHAR(500) NULL AFTER specifications', 'special_instructions');

    // 3. Vendor blacklist status (extend ENUM only if missing)
    const [enumRows] = await conn.query(
      `SELECT COLUMN_TYPE AS ct FROM information_schema.COLUMNS
        WHERE table_schema = DATABASE() AND table_name = 'vendors' AND column_name = 'status'`
    );
    if (enumRows[0] && !String(enumRows[0].ct).includes('blacklisted')) {
      await conn.query(
        `ALTER TABLE vendors MODIFY COLUMN status ENUM('pending','approved','rejected','suspended','blacklisted') NOT NULL DEFAULT 'pending'`
      );
      console.log(`[${label}] vendors.status enum +blacklisted`);
    } else {
      console.log(`[${label}] vendors.status ok`);
    }

    // 4. Vendor 3-strike suspension tracking
    await addCol('vendors', 'consecutive_defaults INT NOT NULL DEFAULT 0 AFTER status', 'consecutive_defaults');
    await addCol('vendors', 'suspended_until DATETIME NULL AFTER consecutive_defaults', 'suspended_until');
    await addCol('vendors', 'suspension_count INT NOT NULL DEFAULT 0 AFTER suspended_until', 'suspension_count');

    // 5. Inbound customer support window (9 AM - 6 PM IST)
    await ensureSetting('support_window_start', '09:00', 'general', 'Support Window Start');
    await ensureSetting('support_window_end', '18:00', 'general', 'Support Window End');

    // 6. notifications.body must fit exact vendor restriction/suspension copies (>500)
    const [bodyRows] = await conn.query(
      `SELECT COLUMN_TYPE AS ct FROM information_schema.COLUMNS
        WHERE table_schema = DATABASE() AND table_name = 'notifications' AND column_name = 'body'`
    );
    if (bodyRows[0] && !String(bodyRows[0].ct).toUpperCase().includes('TEXT')) {
      await conn.query('ALTER TABLE notifications MODIFY COLUMN body TEXT NULL');
      console.log(`[${label}] notifications.body -> TEXT`);
    } else {
      console.log(`[${label}] notifications.body ok`);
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
