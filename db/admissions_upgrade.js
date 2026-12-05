/* Admissions & Educational Institutes Module upgrade:
   admission_categories + admission_applications tables.
   No seed data — all rows created via APIs (admin categories / vendor institutes / customer applications).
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
    await conn.query(`
      CREATE TABLE IF NOT EXISTS admission_categories (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        slug VARCHAR(100) NOT NULL,
        sort_order INT NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_ac_slug (slug)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] admission_categories ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS admission_applications (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        application_code VARCHAR(30) NULL,
        institutes_id INT UNSIGNED NOT NULL,
        user_id INT UNSIGNED NULL,
        student_name VARCHAR(120) NOT NULL,
        phone VARCHAR(30) NOT NULL,
        email VARCHAR(160) NOT NULL,
        qualifying_exam VARCHAR(120) NULL,
        marks_percentage DECIMAL(5,2) NOT NULL,
        notes TEXT NULL,
        applied_at DATETIME NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'SUBMITTED',
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_aa_code (application_code),
        KEY idx_aa_inst (institutes_id),
        KEY idx_aa_user (user_id),
        CONSTRAINT fk_aa_inst FOREIGN KEY (institutes_id) REFERENCES vendor_admissions(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] admission_applications ok`);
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
