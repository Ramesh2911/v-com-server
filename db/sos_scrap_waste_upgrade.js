/* SOS alt contact + department contacts, scrap price card, waste disposal module upgrade.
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

const DEPT_CONTACTS = [
  ['Police', '100'],
  ['Fire Brigade', '101'],
  ['Ambulance / Medical', '108'],
  ['Women & Child Helpline', '1091'],
  ['Cyber Crime / Fraud', '1930'],
  ['Disaster Management', '1077'],
];

const SETTINGS = [
  ['scrap_price_terms', 'T&C: Price may vary after the actual survey at site (+-2% variation in price may be applicable).', 'scrap', 'Scrap price card terms'],
  ['waste_upi_id', 'vcom@upi', 'payments', 'Waste advance UPI ID'],
  ['waste_advance_percent', '50', 'payments', 'Waste advance percent of estimate'],
];

async function addColumnIfMissing(conn, table, column, ddl) {
  const [[row]] = await conn.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  if (!row.n) {
    await conn.query(ddl);
    return true;
  }
  return false;
}

async function upgrade(cfg, label) {
  const conn = await mysql.createConnection(cfg);
  try {
    if (await addColumnIfMissing(conn, 'sos_tickets', 'alt_contact_phone',
      'ALTER TABLE sos_tickets ADD COLUMN alt_contact_phone VARCHAR(20) NULL AFTER requester_phone')) {
      console.log(`[${label}] sos_tickets.alt_contact_phone added`);
    } else {
      console.log(`[${label}] sos_tickets.alt_contact_phone exists`);
    }

    await conn.query(`
      CREATE TABLE IF NOT EXISTS sos_department_contacts (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        phone VARCHAR(30) NOT NULL,
        sort_order INT NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] sos_department_contacts table ok`);

    const [[{ n: dn }]] = await conn.query('SELECT COUNT(*) AS n FROM sos_department_contacts');
    if (dn === 0) {
      for (const [name, phone] of DEPT_CONTACTS) {
        await conn.query('INSERT INTO sos_department_contacts (name, phone, sort_order) VALUES (?,?,?)',
          [name, phone, DEPT_CONTACTS.findIndex((d) => d[0] === name)]);
      }
      console.log(`[${label}] seeded ${DEPT_CONTACTS.length} department contacts`);
    } else {
      console.log(`[${label}] department contacts present (${dn}) - skip seed`);
    }

    await conn.query(`
      CREATE TABLE IF NOT EXISTS scrap_prices (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        category_id INT UNSIGNED NOT NULL,
        price_per_kg DECIMAL(10,2) NOT NULL,
        valid_date DATE NOT NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_scrap_price (category_id, valid_date),
        KEY idx_scrap_price_date (valid_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] scrap_prices table ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS waste_requests (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        request_code VARCHAR(30) NOT NULL,
        user_id INT UNSIGNED NOT NULL,
        category_id INT UNSIGNED NOT NULL,
        description TEXT NOT NULL,
        quantity_note VARCHAR(160) NULL,
        pickup_address VARCHAR(500) NOT NULL,
        latitude DOUBLE NULL,
        longitude DOUBLE NULL,
        contact_phone VARCHAR(30) NOT NULL,
        photo_url VARCHAR(500) NULL,
        special_instructions TEXT NULL,
        status ENUM('REQUESTED','ASSIGNED','ESTIMATED','SCHEDULED','ADVANCE_SUBMITTED','ADVANCE_CONFIRMED','COMPLETED','CANCELLED') NOT NULL DEFAULT 'REQUESTED',
        assigned_vendor_id INT UNSIGNED NULL,
        scheduled_date DATE NULL,
        estimate_total DECIMAL(12,2) NULL,
        cancellation_reason VARCHAR(500) NULL,
        cancelled_at DATETIME NULL,
        assigned_at DATETIME NULL,
        completed_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_waste_code (request_code),
        KEY idx_waste_user (user_id),
        KEY idx_waste_status (status),
        KEY idx_waste_vendor (assigned_vendor_id),
        CONSTRAINT fk_waste_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_waste_vendor FOREIGN KEY (assigned_vendor_id) REFERENCES vendors(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] waste_requests table ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS waste_estimates (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        request_id INT UNSIGNED NOT NULL,
        vendor_id INT UNSIGNED NULL,
        material_price DECIMAL(12,2) NOT NULL,
        pickup_charge DECIMAL(12,2) NOT NULL DEFAULT 0,
        transport_charge DECIMAL(12,2) NOT NULL DEFAULT 0,
        total DECIMAL(12,2) NOT NULL,
        note TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_west_request (request_id),
        CONSTRAINT fk_west_request FOREIGN KEY (request_id) REFERENCES waste_requests(id) ON DELETE CASCADE,
        CONSTRAINT fk_west_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] waste_estimates table ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS waste_prices (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        category_id INT UNSIGNED NOT NULL,
        material VARCHAR(120) NOT NULL,
        price DECIMAL(12,2) NOT NULL,
        pickup_charge DECIMAL(12,2) NOT NULL DEFAULT 0,
        transport_charge DECIMAL(12,2) NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_wprice_category (category_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] waste_prices table ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS waste_advances (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        request_id INT UNSIGNED NOT NULL,
        amount DECIMAL(12,2) NOT NULL,
        utr VARCHAR(60) NOT NULL,
        proof_url VARCHAR(500) NOT NULL,
        status ENUM('submitted','confirmed','rejected') NOT NULL DEFAULT 'submitted',
        confirmed_by INT UNSIGNED NULL,
        confirmed_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_wadv_request (request_id),
        CONSTRAINT fk_wadv_request FOREIGN KEY (request_id) REFERENCES waste_requests(id) ON DELETE CASCADE,
        CONSTRAINT fk_wadv_user FOREIGN KEY (confirmed_by) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] waste_advances table ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS waste_comments (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        request_id INT UNSIGNED NOT NULL,
        author_id INT UNSIGNED NOT NULL,
        author_type ENUM('customer','vendor','admin') NOT NULL,
        body TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_wcom_request (request_id),
        CONSTRAINT fk_wcom_request FOREIGN KEY (request_id) REFERENCES waste_requests(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] waste_comments table ok`);

    for (const [key, value, group, lbl] of SETTINGS) {
      const [[row]] = await conn.query('SELECT id FROM settings WHERE setting_key = ?', [key]);
      if (!row) {
        await conn.query('INSERT INTO settings (setting_key, setting_value, setting_group, label) VALUES (?,?,?,?)',
          [key, value, group, lbl]);
        console.log(`[${label}] setting ${key} seeded`);
      }
    }

    for (const [code, labelTxt] of [['waste.view', 'View waste requests'], ['waste.manage', 'Manage waste requests']]) {
      const [[perm]] = await conn.query('SELECT id FROM permissions WHERE code = ?', [code]);
      let permId;
      if (perm) {
        permId = perm.id;
      } else {
        const [r] = await conn.query('INSERT INTO permissions (code, module, label) VALUES (?, ?, ?)', [code, 'waste', labelTxt]);
        permId = r.insertId;
        console.log(`[${label}] permission ${code} created`);
      }
      for (const roleId of [1, 2]) {
        const [[rp]] = await conn.query('SELECT role_id FROM role_permissions WHERE role_id = ? AND permission_id = ?', [roleId, permId]);
        if (!rp) {
          await conn.query('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [roleId, permId]);
          console.log(`[${label}] ${code} granted to role ${roleId}`);
        }
      }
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
