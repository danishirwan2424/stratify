const express = require("express");
const cors = require("cors"); // ✅ ADD THIS
const app = express();

const pool = require("./config/db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

// ✅ MIDDLEWARE (ORDER MATTERS)
app.use(cors({
    origin: "http://localhost:5173",
    credentials: true
}));

app.use(express.json());

// LOGIN ROUTE
app.post('/login', async (req, res) => {
    const { email, password } = req.body;

    try {
        const result = await pool.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "User not found" });
        }

        const user = result.rows[0];

        const isMatch = await bcrypt.compare(password, user.password_hash);

        if (!isMatch) {
            return res.status(401).json({ message: "Invalid password" });
        }

        const token = jwt.sign(
            { user_id: user.user_id, email: user.email, role: user.role },
            "SECRET_KEY",
            { expiresIn: "1h" }
        );

        res.json({ token, user });

    } catch (err) {
        console.error(err);
        res.status(500).send("Server error");
    }
});


// SIGNUP ROUTE
app.post("/signup", async (req, res) => {
    const { username, email, password } = req.body;

    try {
        // 1. Check if user exists
        const existingUser = await pool.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );

        if (existingUser.rows.length > 0) {
            return res.status(400).json({ message: "Email already exists" });
        }

        // 2. Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // 3. Insert user
        const result = await pool.query(
            `INSERT INTO users (username, email, password_hash)
             VALUES ($1, $2, $3)
             RETURNING user_id, username, email`,
            [username, email, hashedPassword]
        );

        res.status(201).json({
            message: "User created successfully",
            user: result.rows[0]
        });

    } catch (err) {
        console.error(err);
        res.status(500).send("Server error");
    }
});

// START SERVER
app.listen(5000, () => {
    console.log("Server running on port 5000");
});