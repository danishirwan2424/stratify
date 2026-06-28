const { Pool } = require("pg");

const pool = new Pool({
    user: "postgres",
    host: "localhost",
    database: "stratifyDB",
    password: "abc123",
    port: 5432,
});

pool.connect((err, client, release) => {
    if (err) {
        return console.error("Error acquiring client", err.stack);
    }
    console.log("✅ Database Connected!");
    release();
});

pool.on("error", (err) => {
    console.error("Unexpected database error", err);
});

module.exports = pool;