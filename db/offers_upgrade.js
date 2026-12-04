/* Offers & Deals Module upgrade (API doc: docs/offers_api.md):
   offer_categories / offer_departments / offer_claims tables + vendor_offers columns.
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

/* doc section 1 — 6 fixed offer categories */
const OFFER_CATEGORIES = [
  { slug: 'shopping', name: 'Shopping', subtitle: 'Fashion & Lifestyle', color: '#E11D48', bg_color: '#FCE7F3' },
  { slug: 'industrial', name: 'Industrial & Hardware', subtitle: 'Tools & Machinery', color: '#D97706', bg_color: '#FEF3C7' },
  { slug: 'restaurants', name: 'Restaurants', subtitle: 'Dining & Food', color: '#16A34A', bg_color: '#DCFCE7' },
  { slug: 'beauty', name: 'Beauty', subtitle: 'Salons & Parlours', color: '#9333EA', bg_color: '#F3E8FF' },
  { slug: 'wellness', name: 'Wellness', subtitle: 'Spa & Ayurveda', color: '#0D9488', bg_color: '#CCFBF1' },
  { slug: 'travel', name: 'Travel', subtitle: 'Trips & Stays', color: '#0284C7', bg_color: '#E0F2FE' },
];

/* doc section 5 — admin-managed departments ("All" is always prepended by the API) */
const DEPARTMENTS = ['Women', 'Men', 'Kids', 'Home'];

async function addColumn(conn, table, name, ddl) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, name]
  );
  if (rows[0].n === 0) {
    await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN ${name} ${ddl}`);
    console.log(`[${table}.${name}] added`);
  }
}

async function addIndex(conn, table, name, cols) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS n FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [table, name]
  );
  if (rows[0].n === 0) {
    await conn.query(`ALTER TABLE \`${table}\` ADD INDEX \`${name}\` (${cols})`);
    console.log(`[${table}.${name}] index added`);
  }
}

async function upgrade(cfg, label) {
  const conn = await mysql.createConnection(cfg);
  try {
    // ---------- new tables ----------
    await conn.query(`
      CREATE TABLE IF NOT EXISTS offer_categories (
        id VARCHAR(20) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        subtitle VARCHAR(160) NULL,
        image VARCHAR(500) NULL,
        color VARCHAR(10) NULL,
        bg_color VARCHAR(10) NULL,
        sort_order INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] offer_categories ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS offer_departments (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(60) NOT NULL,
        sort_order INT NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_od_name (name)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] offer_departments ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS offer_claims (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        offer_id INT UNSIGNED NOT NULL,
        user_id INT UNSIGNED NULL,
        action ENUM('coupon_copy','shop_now','vendor_redirect') NOT NULL,
        coupon_code VARCHAR(60) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_oc_offer (offer_id),
        KEY idx_oc_user (user_id),
        CONSTRAINT fk_oc_offer FOREIGN KEY (offer_id) REFERENCES vendor_offers(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] offer_claims ok`);

    // ---------- vendor_offers new columns ----------
    await addColumn(conn, 'vendor_offers', 'category_id', "VARCHAR(20) NULL");
    await addColumn(conn, 'vendor_offers', 'city', 'VARCHAR(100) NULL');
    await addColumn(conn, 'vendor_offers', 'terms', 'JSON NULL');
    await addColumn(conn, 'vendor_offers', 'gradient_start', 'VARCHAR(10) NULL');
    await addColumn(conn, 'vendor_offers', 'gradient_end', 'VARCHAR(10) NULL');
    await addColumn(conn, 'vendor_offers', 'vendor_url', 'VARCHAR(300) NULL');
    await addColumn(conn, 'vendor_offers', 'address', 'VARCHAR(300) NULL');
    await addColumn(conn, 'vendor_offers', 'phone', 'VARCHAR(30) NULL');
    await addColumn(conn, 'vendor_offers', 'is_verified', 'TINYINT(1) NOT NULL DEFAULT 0');
    await addIndex(conn, 'vendor_offers', 'idx_vo_status_valid', 'request_status, valid_till');
    await addIndex(conn, 'vendor_offers', 'idx_vo_category', 'category_id');

    // ---------- seed offer categories (only when empty) ----------
    const [[{ n1 }]] = await conn.query('SELECT COUNT(*) AS n1 FROM offer_categories');
    if (n1 === 0) {
      for (const [i, c] of OFFER_CATEGORIES.entries()) {
        await conn.query(
          `INSERT INTO offer_categories (id, name, subtitle, image, color, bg_color, sort_order)
           VALUES (?,?,?,?,?,?,?)`,
          [c.slug, c.name, c.subtitle, null, c.color, c.bg_color, i]
        );
      }
      console.log(`[${label}] seeded ${OFFER_CATEGORIES.length} offer categories`);
    } else {
      console.log(`[${label}] offer_categories already seeded (${n1}) — skip`);
    }

    // ---------- seed departments (only when empty) ----------
    const [[{ n2 }]] = await conn.query('SELECT COUNT(*) AS n2 FROM offer_departments');
    if (n2 === 0) {
      for (const [i, name] of DEPARTMENTS.entries()) {
        await conn.query(
          'INSERT INTO offer_departments (name, sort_order) VALUES (?,?)',
          [name, i]
        );
      }
      console.log(`[${label}] seeded ${DEPARTMENTS.length} departments`);
    } else {
      console.log(`[${label}] offer_departments already seeded (${n2}) — skip`);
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
