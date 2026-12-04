/* Vendor Post Management upgrade (API doc sections 9-15):
   6 new tables + events / hotel_properties / hotel_rooms columns + const seeds.
   Idempotent: safe to run on local + live. */
const mysql = require('mysql2/promise');
const { SOS_CATEGORIES } = require('../src/modules/sos/categories.const');
const { SCRAP_CATEGORIES } = require('../src/modules/scrap/categories.const');

const REMOTE = {
  host: 'b4ymerf6b5blcfdyr2ol-mysql.services.clever-cloud.com',
  port: 3306,
  user: 'uzzj8iz17bp2hjzd',
  password: 'JekseWO6p8SIyxGQoJKs',
  database: 'b4ymerf6b5blcfdyr2ol',
};
const LOCAL = { host: 'localhost', user: 'root', password: 'Ramesh@0329', database: 'vcom_db' };

const WF_ENUM = "ENUM('PENDING_ADMIN','APPROVED','REJECTED')";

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
      CREATE TABLE IF NOT EXISTS vendor_sos_categories (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        vendor_id INT UNSIGNED NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NULL,
        helpline VARCHAR(30) NULL,
        theme_color VARCHAR(10) NULL,
        image_url VARCHAR(500) NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 0,
        responder_unit VARCHAR(160) NULL,
        response_eta VARCHAR(60) NULL,
        request_status ${WF_ENUM} NOT NULL DEFAULT 'PENDING_ADMIN',
        rejection_reason VARCHAR(500) NULL,
        admin_remark VARCHAR(500) NULL,
        reviewed_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_vsoc_vendor (vendor_id),
        CONSTRAINT fk_vsoc_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] vendor_sos_categories ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS scrap_categories (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        vendor_id INT UNSIGNED NULL,
        name VARCHAR(160) NOT NULL,
        description VARCHAR(500) NULL,
        theme_color VARCHAR(10) NULL,
        image_url VARCHAR(500) NULL,
        request_status ${WF_ENUM} NOT NULL DEFAULT 'PENDING_ADMIN',
        rejection_reason VARCHAR(500) NULL,
        admin_remark VARCHAR(500) NULL,
        reviewed_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_scat_vendor (vendor_id),
        CONSTRAINT fk_scat_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] scrap_categories ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS vendor_offers (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        vendor_id INT UNSIGNED NOT NULL,
        store_name VARCHAR(200) NOT NULL,
        category VARCHAR(100) NULL,
        discount_title VARCHAR(200) NOT NULL,
        discount_subtitle VARCHAR(300) NULL,
        coupon_code VARCHAR(60) NULL,
        valid_till VARCHAR(40) NULL,
        location VARCHAR(200) NULL,
        description TEXT NULL,
        items JSON NULL,
        image_url VARCHAR(500) NULL,
        request_status ${WF_ENUM} NOT NULL DEFAULT 'PENDING_ADMIN',
        rejection_reason VARCHAR(500) NULL,
        admin_remark VARCHAR(500) NULL,
        reviewed_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_vof_vendor (vendor_id),
        CONSTRAINT fk_vof_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] vendor_offers ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS vendor_hr_jobs (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        vendor_id INT UNSIGNED NOT NULL,
        job_title VARCHAR(200) NOT NULL,
        department VARCHAR(160) NULL,
        employment_type VARCHAR(60) NOT NULL,
        work_mode VARCHAR(60) NULL,
        vacancies INT UNSIGNED NULL,
        experience VARCHAR(80) NULL,
        min_salary VARCHAR(40) NULL,
        max_salary VARCHAR(40) NULL,
        location VARCHAR(200) NOT NULL,
        qualification VARCHAR(200) NULL,
        deadline VARCHAR(40) NULL,
        contact_phone VARCHAR(30) NULL,
        skills JSON NULL,
        description TEXT NULL,
        image_url VARCHAR(500) NULL,
        request_status ${WF_ENUM} NOT NULL DEFAULT 'PENDING_ADMIN',
        rejection_reason VARCHAR(500) NULL,
        admin_remark VARCHAR(500) NULL,
        reviewed_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_vhj_vendor (vendor_id),
        CONSTRAINT fk_vhj_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] vendor_hr_jobs ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS vendor_admissions (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        vendor_id INT UNSIGNED NOT NULL,
        institute_name VARCHAR(255) NOT NULL,
        short_name VARCHAR(120) NULL,
        category VARCHAR(120) NULL,
        stream_category VARCHAR(160) NULL,
        institute_type VARCHAR(120) NULL,
        nirf_rank VARCHAR(20) NULL,
        nirf_category VARCHAR(80) NULL,
        nirf_overall VARCHAR(20) NULL,
        location VARCHAR(200) NOT NULL,
        address VARCHAR(300) NULL,
        academic_year VARCHAR(20) NULL,
        admission_status VARCHAR(20) NULL,
        apply_start_date VARCHAR(40) NULL,
        apply_end_date VARCHAR(40) NULL,
        counselling_period VARCHAR(80) NULL,
        has_website TINYINT(1) NULL,
        website_url VARCHAR(300) NULL,
        key_highlights JSON NULL,
        courses JSON NOT NULL,
        image_url VARCHAR(500) NULL,
        request_status ${WF_ENUM} NOT NULL DEFAULT 'PENDING_ADMIN',
        rejection_reason VARCHAR(500) NULL,
        admin_remark VARCHAR(500) NULL,
        reviewed_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_vad_vendor (vendor_id),
        CONSTRAINT fk_vad_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] vendor_admissions ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS vendor_legal_services (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        vendor_id INT UNSIGNED NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NULL,
        advocate_name VARCHAR(160) NOT NULL,
        experience_years VARCHAR(40) NULL,
        jurisdiction VARCHAR(255) NULL,
        languages JSON NULL,
        consultation_fee VARCHAR(40) NULL,
        theme_color VARCHAR(10) NULL,
        image_url VARCHAR(500) NULL,
        request_status ${WF_ENUM} NOT NULL DEFAULT 'PENDING_ADMIN',
        rejection_reason VARCHAR(500) NULL,
        admin_remark VARCHAR(500) NULL,
        reviewed_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_vls_vendor (vendor_id),
        CONSTRAINT fk_vls_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] vendor_legal_services ok`);

    // ---------- events: vendor submission workflow columns ----------
    await addColumn(conn, 'events', 'vendor_id', 'INT UNSIGNED NULL');
    await addColumn(conn, 'events', 'end_date', 'DATE NULL');
    await addColumn(conn, 'events', 'end_time', 'VARCHAR(8) NULL');
    await addColumn(conn, 'events', 'has_website', 'TINYINT(1) NULL');
    await addColumn(conn, 'events', 'website_url', 'VARCHAR(300) NULL');
    await addColumn(conn, 'events', 'has_registration_fee', 'TINYINT(1) NULL');
    await addColumn(conn, 'events', 'registration_price', 'VARCHAR(40) NULL');
    await addColumn(conn, 'events', 'request_status', `${WF_ENUM} NULL`);
    await addColumn(conn, 'events', 'rejection_reason', 'VARCHAR(500) NULL');
    await addColumn(conn, 'events', 'admin_remark', 'VARCHAR(500) NULL');
    await addColumn(conn, 'events', 'reviewed_at', 'DATETIME NULL');
    await addIndex(conn, 'events', 'idx_events_vendor', 'vendor_id');
    console.log(`[${label}] events workflow columns ok`);

    // ---------- hotel_properties: vendor submission workflow columns ----------
    await addColumn(conn, 'hotel_properties', 'vendor_id', 'INT UNSIGNED NULL');
    await addColumn(conn, 'hotel_properties', 'address', 'VARCHAR(300) NULL');
    await addColumn(conn, 'hotel_properties', 'contact_phone', 'VARCHAR(30) NULL');
    await addColumn(conn, 'hotel_properties', 'request_status', `${WF_ENUM} NULL`);
    await addColumn(conn, 'hotel_properties', 'rejection_reason', 'VARCHAR(500) NULL');
    await addColumn(conn, 'hotel_properties', 'admin_remark', 'VARCHAR(500) NULL');
    await addColumn(conn, 'hotel_properties', 'reviewed_at', 'DATETIME NULL');
    await addIndex(conn, 'hotel_properties', 'idx_hprop_vendor', 'vendor_id');
    console.log(`[${label}] hotel_properties workflow columns ok`);

    // ---------- hotel_rooms: vendor room doc fields ----------
    await addColumn(conn, 'hotel_rooms', 'description', 'TEXT NULL');
    await addColumn(conn, 'hotel_rooms', 'bathroom_features', 'JSON NULL');
    await addColumn(conn, 'hotel_rooms', 'room_inclusions', 'JSON NULL');
    console.log(`[${label}] hotel_rooms doc columns ok`);

    // ---------- seed admin/existing SOS categories from const (only when no admin rows) ----------
    const [[{ n1 }]] = await conn.query(
      'SELECT COUNT(*) AS n1 FROM vendor_sos_categories WHERE vendor_id IS NULL'
    );
    if (n1 === 0) {
      for (const c of SOS_CATEGORIES) {
        await conn.query(
          `INSERT INTO vendor_sos_categories
             (id, vendor_id, title, description, helpline, theme_color, image_url, is_active, request_status)
           VALUES (?, NULL, ?, ?, ?, ?, ?, 1, 'APPROVED')`,
          [c.id, c.name, c.subtitle, c.helpline, c.theme_color, c.image_url]
        );
      }
      console.log(`[${label}] seeded ${SOS_CATEGORIES.length} SOS categories (admin, APPROVED)`);
    } else {
      console.log(`[${label}] SOS categories already seeded (${n1}) — skip`);
    }

    // ---------- seed admin/existing scrap categories from const ----------
    const [[{ n2 }]] = await conn.query(
      'SELECT COUNT(*) AS n2 FROM scrap_categories WHERE vendor_id IS NULL'
    );
    if (n2 === 0) {
      for (const c of SCRAP_CATEGORIES) {
        await conn.query(
          `INSERT INTO scrap_categories
             (id, vendor_id, name, description, theme_color, image_url, request_status)
           VALUES (?, NULL, ?, ?, ?, ?, 'APPROVED')`,
          [c.id, c.name, c.description, c.theme_color, c.image === 'imageling' ? null : c.image]
        );
      }
      console.log(`[${label}] seeded ${SCRAP_CATEGORIES.length} scrap categories (admin, APPROVED)`);
    } else {
      console.log(`[${label}] scrap categories already seeded (${n2}) — skip`);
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
