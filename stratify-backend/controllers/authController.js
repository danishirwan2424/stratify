const pool = require("../config/db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

// =========================
// LOGIN
// =========================
exports.login = async (req, res) => {
  const { email, password } = req.body;

  try {
    console.log("🔐 LOGIN ATTEMPT:", email);

    // 🔍 FIND USER
    const result = await pool.query(
      "SELECT * FROM users WHERE email = $1",
      [email]
    );

    if (result.rows.length === 0) {
      console.log("❌ User not found");
      return res.status(404).json({ message: "User not found" });
    }

    const user = result.rows[0];
    console.log("✅ USER FOUND:", user.user_id);

    // 🚫 BLOCK BANNED USER
    if (user.is_banned) {
      return res.status(403).json({
        message: "Your account has been banned",
      });
    }

    // 🔐 PASSWORD CHECK
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      console.log("❌ Invalid password");
      return res.status(401).json({ message: "Invalid password" });
    }

    // 🔥 UPDATE BOTH last_login + last_active (ONE QUERY)
    const updateResult = await pool.query(
      `
      UPDATE users 
      SET last_login = CURRENT_TIMESTAMP,
          last_active = CURRENT_TIMESTAMP
      WHERE user_id = $1
      RETURNING last_login, last_active
      `,
      [user.user_id]
    );

    console.log("🕒 UPDATED:", updateResult.rows);

    // 🔐 TOKEN
    const token = jwt.sign(
      {
        user_id: user.user_id,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET || "SECRET_KEY",
      { expiresIn: "1h" }
    );

    res.json({
      message: "Login successful",
      token,
      user: {
        user_id: user.user_id,
        username: user.username,
        email: user.email,
        role: user.role,
        is_verified: user.is_verified,
        last_login: updateResult.rows[0]?.last_login,
        last_active: updateResult.rows[0]?.last_active,
      },
    });

  } catch (err) {
    console.error("❌ Login error:", err);
    res.status(500).json({ message: "Server error" });
  }
};

// =========================
// SIGNUP
// =========================
exports.signup = async (req, res) => {
  const { username, email, password } = req.body;

  try {
    const existingUser = await pool.query(
      "SELECT * FROM users WHERE email = $1",
      [email]
    );

    if (existingUser.rows.length > 0) {
      return res.status(400).json({ message: "Email already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (username, email, password_hash, role, is_verified)
       VALUES ($1, $2, $3, 'member', false)
       RETURNING user_id, username, email, role, created_at`,
      [username, email, hashedPassword]
    );

    res.status(201).json({
      message: "User created successfully",
      user: result.rows[0],
    });

  } catch (err) {
    console.error("❌ Signup error:", err);
    res.status(500).json({ message: "Server error" });
  }
};

// =========================
// UPDATE LAST ACTIVE (API)
// =========================
exports.updateLastActive = async (req, res) => {
  const { user_id } = req.body;

  try {
    const result = await pool.query(
      `
      UPDATE users 
      SET last_active = CURRENT_TIMESTAMP 
      WHERE user_id = $1
      RETURNING last_active
      `,
      [user_id]
    );

    console.log("🟢 ACTIVE UPDATE:", result.rows);

    res.json({ success: true, last_active: result.rows[0]?.last_active });

  } catch (err) {
    console.error("❌ last_active error:", err);
    res.status(500).json({ message: "Server error" });
  }
};