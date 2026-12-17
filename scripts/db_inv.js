// DB inventory (temp utility)
const mysql = require('mysql2/promise');
(async () => {
  const c = await mysql.createConnection({ host: 'localhost', user: 'root', password: 'Ramesh@0329', database: 'vcom_db' });
  const [t] = await c.query('SHOW TABLES');
  const names = t.map((x) => Object.values(x)[0]);
  for (const x of names) {
    try {
      const [[r]] = await c.query('SELECT COUNT(*) n FROM `' + x + '`');
      if (r.n > 0) console.log(x + ':' + r.n);
    } catch (e) {}
  }
  const [u] = await c.query("SELECT id,email,user_type FROM users WHERE status='active'");
  console.log('USERS', JSON.stringify(u));
  await c.end();
  process.exit(0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
