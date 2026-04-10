const pool = require('./config/db');

pool.query('SELECT NOW()', (err, res) => {
    if (err) {
        console.error('DB error:', err);
    } else {
        console.log('Connected:', res.rows);
    }
    pool.end();
});