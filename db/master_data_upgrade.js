/* Master data upgrade:
   - admission_institute_types (empty — admin-managed, no seed)
   - scrap_pickup_slots (seeded from categories.const PICKUP_SLOTS when empty)
   - scrap_requests.pickup_type ENUM -> VARCHAR(30)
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

/* existing categories.const.js PICKUP_SLOTS values */
const WEIGHT_RANGES = ['< 15 kg (Light)', '15 - 50 kg (Standard)', '50 - 150 kg (Heavy)', '> 150 kg (Commercial Bulk)'];
const PICKUP_TYPES = [
  { value: 'Doorstep', title: 'Doorstep Pickup', description: 'Homes, Flats & Apartments' },
  { value: 'Bulk', title: 'Bulk / Commercial', description: 'Offices, Shops & Warehouses' },
];
const TIME_SLOTS = ['09:00 AM - 12:00 PM', '10:00 AM - 01:00 PM', '02:00 PM - 05:00 PM', '05:00 PM - 07:30 PM'];

async function upgrade(cfg, label) {
  const conn = await mysql.createConnection(cfg);
  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS admission_institute_types (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(80) NOT NULL,
        sort_order INT NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_ait_name (name)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] admission_institute_types ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS scrap_pickup_slots (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        slot_type VARCHAR(20) NOT NULL,
        value VARCHAR(80) NOT NULL,
        title VARCHAR(80) NULL,
        description VARCHAR(160) NULL,
        sort_order INT NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_sps_type_value (slot_type, value)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] scrap_pickup_slots ok`);

    /* seed from const when empty (existing live behavior preserved) */
    const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM scrap_pickup_slots');
    if (n === 0) {
      let ord = 0;
      for (const v of WEIGHT_RANGES) {
        await conn.query(
          'INSERT INTO scrap_pickup_slots (slot_type, value, sort_order) VALUES (?,?,?)',
          ['WEIGHT', v, ord++]
        );
      }
      ord = 0;
      for (const p of PICKUP_TYPES) {
        await conn.query(
          'INSERT INTO scrap_pickup_slots (slot_type, value, title, description, sort_order) VALUES (?,?,?,?,?)',
          ['PICKUP_TYPE', p.value, p.title, p.description, ord++]
        );
      }
      ord = 0;
      for (const t of TIME_SLOTS) {
        await conn.query(
          'INSERT INTO scrap_pickup_slots (slot_type, value, sort_order) VALUES (?,?,?)',
          ['TIME_SLOT', t, ord++]
        );
      }
      console.log(`[${label}] seeded scrap_pickup_slots (4 weight + 2 pickup + 4 timeslot)`);
    } else {
      console.log(`[${label}] scrap_pickup_slots already seeded (${n}) — skip`);
    }

    /* pickup_type ENUM('Doorstep','Bulk') -> VARCHAR(30) */
    const [cols] = await conn.query(
      `SELECT COLUMN_TYPE FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'scrap_requests' AND COLUMN_NAME = 'pickup_type'`
    );
    if (cols.length && /enum/i.test(cols[0].COLUMN_TYPE)) {
      await conn.query(`ALTER TABLE scrap_requests MODIFY pickup_type VARCHAR(30) NOT NULL DEFAULT 'Doorstep'`);
      console.log(`[${label}] scrap_requests.pickup_type ENUM -> VARCHAR(30)`);
    } else {
      console.log(`[${label}] scrap_requests.pickup_type already VARCHAR — skip`);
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
