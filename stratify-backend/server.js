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



//--- LOGIN ROUTE ---//
app.post("/login", async (req, res) => {
    const { email, password } = req.body;

    try {
        // 1. Find user by email
        const result = await pool.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "User not found" });
        }

        const user = result.rows[0];

        // 2. Compare password with hash
        const isMatch = await bcrypt.compare(password, user.password_hash);

        if (!isMatch) {
            return res.status(401).json({ message: "Invalid password" });
        }

        // 3. Generate JWT token
        const token = jwt.sign(
            {
                user_id: user.user_id,
                email: user.email,
                role: user.role
            },
            "SECRET_KEY", // ⚠️ move to .env later
            { expiresIn: "1h" }
        );

        // 4. Send response (NO password returned)
        res.json({
            message: "Login successful",
            token,
            user: {
                user_id: user.user_id,
                username: user.username,
                email: user.email,
                role: user.role
            }
        });

    } catch (err) {
        console.error(err);
        res.status(500).send("Server error");
    }
});



//--- SIGNUP API ---//
app.post("/signup", async (req, res) => {
    const { username, email, password } = req.body;

    try {
        // check existing user
        const existingUser = await pool.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );

        if (existingUser.rows.length > 0) {
            return res.status(400).json({ message: "Email already exists" });
        }

        // hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // insert user (role will auto = 'member' from DB default)
        const result = await pool.query(
            `INSERT INTO users (username, email, password_hash)
             VALUES ($1, $2, $3)
             RETURNING user_id, username, email, role, created_at`,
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


<script src="http://localhost:8097"></script>
// START SERVER
app.listen(5000, () => {
    console.log("Server running on port 5000");
});