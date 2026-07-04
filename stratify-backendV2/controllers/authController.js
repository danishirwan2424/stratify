const pool = require("../database/connection");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
 
// =========================
// SIGN UP
// =========================
exports.signup = async (req, res) => {
    try {
        const { username, email, password } = req.body;

        // Validate input
        if (!username || !email || !password) {
            return res.status(400).json({
                message: "All fields are required."
            });
        }

        // Check if username or email already exists
        const existingUser = await pool.query(
            `SELECT username, email
             FROM users
             WHERE username = $1 OR email = $2`,
            [username, email]
        );

        if (existingUser.rows.length > 0) {
            const user = existingUser.rows[0];
        
            const usernameExists = user.username === username;
            const emailExists = user.email === email;
        
            if (usernameExists && emailExists) {
                return res.status(409).json({
                    message: "Username and email already exist."
                });
            }
          
            if (usernameExists) {
                return res.status(409).json({
                    message: "Username already exists."
                });
            }
          
            if (emailExists) {
                return res.status(409).json({
                    message: "Email already exists."
                });
            }
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 10);

        // Insert new user
        await pool.query(
            `INSERT INTO users
                (username, email, password_hash)
             VALUES
                ($1, $2, $3)`,
            [username, email, passwordHash]
        );

        res.status(201).json({
            message: "Account created successfully!"
        });

    } catch (err) {
        console.error("Signup Error:", err);

        res.status(500).json({
            message: "Internal server error."
        });
    }
};


// =========================
// LOGIN
// =========================
exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        // Validate input
        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required."
            });
        }

        // Find user by email
        const result = await pool.query(
            `SELECT
                user_id,
                username,
                email,
                password_hash,
                role,
                is_banned
             FROM users
             WHERE email = $1`,
            [email]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const user = result.rows[0];

        // Check if account is banned
        if (user.is_banned) {
            return res.status(403).json({
                message: "Your account has been banned."
            });
        }

        // Compare password
        const validPassword = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!validPassword) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        // Update last login
        await pool.query(
            `UPDATE users
             SET last_login = NOW(),
                 last_active = NOW()
             WHERE user_id = $1`,
            [user.user_id]
        );

        // 2. Generate a REAL structured JWT token
        // Use a fallback string if you haven't set up your .env file yet
        const jwtSecret = process.env.JWT_SECRET || "your_super_secret_fallback_key";
        
        const token = jwt.sign(
            { 
                user_id: user.user_id, 
                email: user.email, 
                role: user.role 
            },
            jwtSecret,
            { expiresIn: "1d" } // Token expires in 1 day
        );

        // Return response
        res.status(200).json({
            message: "Login successful.",
            token, // This will now be a valid headers.payload.signature string!
            user: {
                user_id: user.user_id,
                username: user.username,
                email: user.email,
                role: user.role,
            }
        });

    } catch (err) {
        console.error("Login Error:", err);

        res.status(500).json({
            message: "Internal server error."
        });
    }
};

// =========================
// LOGOUT
// =========================
exports.logout = (req, res) => {
    res.json({
        message: "Logged out successfully."
    });
};