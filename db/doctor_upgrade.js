/* Consult a Doctor module upgrade: doctors + doctor_payments tables, settings,
   permissions and seed doctors. Idempotent: safe to run on local + live. */
const mysql = require('mysql2/promise');

const REMOTE = {
  host: 'b4ymerf6b5blcfdyr2ol-mysql.services.clever-cloud.com',
  port: 3306,
  user: 'uzzj8iz17bp2hjzd',
  password: 'JekseWO6p8SIyxGQoJKs',
  database: 'b4ymerf6b5blcfdyr2ol',
};
const LOCAL = { host: 'localhost', user: 'root', password: 'Ramesh@0329', database: 'vcom_db' };

const SETTINGS = [
  ['doctor_fee_base', '400', 'payments', 'Consult doctor call fee (base, INR)'],
  ['doctor_gst_percent', '18', 'payments', 'Consult doctor GST percent'],
  ['doctor_window_start', '20:00', 'settings', 'Consult doctor service window start (IST)'],
  ['doctor_window_end', '23:00', 'settings', 'Consult doctor service window end (IST)'],
  ['doctor_sunday_mode', 'full', 'settings', 'Sunday policy: full | evening'],
  ['doctor_sunday_start', '08:00', 'settings', 'Sunday full-day window start (IST)'],
  ['doctor_sunday_end', '23:00', 'settings', 'Sunday full-day window end (IST)'],
  [
    'doctor_disclaimer',
    'This service is a doctor-contact facilitation service, not an emergency response. For immediate medical emergencies, contact 112 or visit the nearest hospital.',
    'settings',
    'Consult doctor disclaimer',
  ],
  [
    'doctor_closed_message',
    'Please contact nearby hospitals or doctors for your emergency. This service is available only after 8 PM.',
    'settings',
    'Consult doctor closed-hours message',
  ],
];

const DOCTORS = [
  ['Dr. Ramesh Kumar', 'General Physician', 'MBBS, MD', 15, 'City Care Hospital', 'English, Hindi', 'Bengaluru, Mysuru', '+919876543210', 4.8, 120, 1],
  ['Dr. Priya Sharma', 'Paediatrician', 'MBBS, DCH', 12, 'Sunrise Children Hospital', 'English, Kannada, Hindi', 'Bengaluru', '+919845012345', 4.6, 98, 0],
  ['Dr. Arjun Mehta', 'Cardiologist', 'MBBS, MD, DM (Cardiology)', 18, 'Heart & Care Institute', 'English, Hindi', 'Bengaluru, Hubli', '+919886011223', 4.9, 210, 1],
  ['Dr. Kavya Reddy', 'Dermatologist', 'MBBS, MD (Dermatology)', 9, 'Skin Wellness Clinic', 'English, Telugu, Kannada', 'Bengaluru', '+919900112233', 4.7, 76, 0],
  ['Dr. Suresh Iyer', 'Neurologist', 'MBBS, MD, DM (Neurology)', 21, 'Neuro Sciences Hospital', 'English, Tamil, Hindi', 'Chennai, Bengaluru', '+919840098765', 4.9, 165, 1],
  ['Dr. Meera Joshi', 'Gynaecologist', 'MBBS, MS (Obs & Gyn)', 14, 'Women Care Hospital', 'English, Hindi, Marathi', 'Pune, Bengaluru', '+919822044556', 4.8, 143, 0],
  ['Dr. Kabir Das', 'General Physician', 'MBBS, DNB (Family Medicine)', 7, 'Metro Family Clinic', 'English, Bengali, Hindi', 'Kolkata', '+919830077889', 4.5, 64, 1],
  ['Dr. Ananya Rao', 'Paediatrician', 'MBBS, MD (Paediatrics)', 11, 'Little Angels Hospital', 'English, Kannada', 'Mysuru, Bengaluru', '+919980066554', 4.7, 112, 0],
];

async function upgrade(cfg, label) {
  const conn = await mysql.createConnection(cfg);
  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS doctors (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        photo_url VARCHAR(500) NULL,
        specialisation VARCHAR(100) NOT NULL,
        qualifications VARCHAR(255) NOT NULL,
        experience_years INT NOT NULL DEFAULT 0,
        affiliation VARCHAR(150) NULL,
        languages VARCHAR(255) NULL,
        locations VARCHAR(255) NULL,
        bio TEXT NULL,
        phone VARCHAR(15) NOT NULL,
        rating_avg DECIMAL(2,1) NOT NULL DEFAULT 0,
        rating_count INT NOT NULL DEFAULT 0,
        available_days VARCHAR(20) NULL,
        available_from TIME NULL,
        available_to TIME NULL,
        is_online TINYINT(1) NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        consent_to_share TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_doctor_spec (specialisation),
        KEY idx_doctor_online (is_online, is_active)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] doctors table ok`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS doctor_payments (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id INT UNSIGNED NOT NULL,
        doctor_id INT UNSIGNED NOT NULL,
        order_id VARCHAR(64) NOT NULL,
        payment_session_id VARCHAR(255) NULL,
        payment_id VARCHAR(64) NULL,
        base_amount DECIMAL(10,2) NOT NULL,
        gst_amount DECIMAL(10,2) NOT NULL,
        total_amount DECIMAL(10,2) NOT NULL,
        status ENUM('pending','paid','failed','expired') NOT NULL DEFAULT 'pending',
        method VARCHAR(30) NULL,
        paid_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_dp_order (order_id),
        KEY idx_dp_user_doctor (user_id, doctor_id),
        KEY idx_dp_status (status),
        CONSTRAINT fk_dp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_dp_doctor FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    console.log(`[${label}] doctor_payments table ok`);

    for (const [key, value, group, lbl] of SETTINGS) {
      const [[row]] = await conn.query('SELECT id FROM settings WHERE setting_key = ?', [key]);
      if (!row) {
        await conn.query(
          'INSERT INTO settings (setting_key, setting_value, setting_group, label) VALUES (?,?,?,?)',
          [key, value, group, lbl]
        );
        console.log(`[${label}] setting ${key} seeded`);
      }
    }

    for (const [code, labelTxt] of [
      ['doctors.view', 'View doctors'],
      ['doctors.manage', 'Manage doctors'],
    ]) {
      const [[perm]] = await conn.query('SELECT id FROM permissions WHERE code = ?', [code]);
      let permId;
      if (perm) {
        permId = perm.id;
      } else {
        const [r] = await conn.query('INSERT INTO permissions (code, module, label) VALUES (?, ?, ?)', [
          code,
          'doctors',
          labelTxt,
        ]);
        permId = r.insertId;
        console.log(`[${label}] permission ${code} created`);
      }
      for (const roleId of [1, 2]) {
        const [[rp]] = await conn.query(
          'SELECT role_id FROM role_permissions WHERE role_id = ? AND permission_id = ?',
          [roleId, permId]
        );
        if (!rp) {
          await conn.query('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [roleId, permId]);
          console.log(`[${label}] ${code} granted to role ${roleId}`);
        }
      }
    }

    const [[{ n: dn }]] = await conn.query('SELECT COUNT(*) AS n FROM doctors');
    if (dn === 0) {
      for (const d of DOCTORS) {
        await conn.query(
          `INSERT INTO doctors
             (name, specialisation, qualifications, experience_years, affiliation, languages, locations,
              phone, rating_avg, rating_count, is_online, consent_to_share)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,1)`,
          [d[0], d[1], d[2], d[3], d[4], d[5], d[6], d[7], d[8], d[9], d[10]]
        );
      }
      console.log(`[${label}] seeded ${DOCTORS.length} doctors`);
    } else {
      console.log(`[${label}] doctors present (${dn}) - skip seed`);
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
