/* One-off: remove hotel smoke-test rows + restore prop-103 aggregates. Idempotent. */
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
    const [rv] = await conn.query(
      `DELETE rv FROM hotel_reviews rv
         JOIN hotel_reservations h ON h.id = rv.reservation_id
        WHERE h.guest_name = 'Smoke Tester'`
    );
    const [rv2] = await conn.query(`DELETE FROM hotel_reviews WHERE property_id = 'prop-103'`);
    const [rs] = await conn.query(`DELETE FROM hotel_reservations WHERE guest_name = 'Smoke Tester'`);
    await conn.query(`UPDATE hotel_properties SET guest_rating = 4.7, reviews_count = 198 WHERE id = 'prop-103'`);
    const [[c1]] = await conn.query(`SELECT COUNT(*) n FROM hotel_reservations`);
    const [[c2]] = await conn.query(`SELECT COUNT(*) n FROM hotel_reviews`);
    const [[p103]] = await conn.query(`SELECT guest_rating, reviews_count FROM hotel_properties WHERE id = 'prop-103'`);
    console.log(`[${label}] reviews deleted=${rv.affectedRows + rv2.affectedRows}, reservations deleted=${rs.affectedRows}; now: reservations=${c1.n}, reviews=${c2.n}, prop-103=${p103.guest_rating}/${p103.reviews_count}`);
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
