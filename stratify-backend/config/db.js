const { Pool } = require('pg');

const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'stratify_db',
    password: 'abc123',
    port: 5432,
});


pool.connect((err, client, release) => {
    if (err) {
        return console.error('Error acquiring client', err.stack);
    }
    console.log('Successfully connected to PostgreSQL!');
    release(); 
});
// --------------------------

module.exports = pool;


