const pool = require("../config/db");

// =========================
// GET ALL USERS (WITH SEARCH)
// =========================
exports.getUsers = async (req, res) => {
  const { search } = req.query;

  try {
    let query = `
      SELECT 
        user_id,
        username,
        email,
        role,
        is_verified,
        is_banned,
        created_at
      FROM users
    `;

    const values = [];

    if (search) {
      query += ` WHERE username ILIKE $1 OR email ILIKE $1`;
      values.push(`%${search}%`);
    }

    query += ` ORDER BY created_at DESC`;

    const result = await pool.query(query, values);

    res.json(result.rows);

  } catch (err) {
    console.error("❌ getUsers error:", err);
    res.status(500).json({ error: "Server error" });
  }
};

// =========================
// PROMOTE USER TO ADMIN
// =========================
exports.promoteUser = async (req, res) => {
  const { user_id, admin_user_id } = req.body;

  try {
    // 🔐 check superadmin
    const check = await pool.query(
      "SELECT role FROM users WHERE user_id = $1",
      [admin_user_id]
    );

    if (check.rows[0]?.role !== "superadmin") {
      return res.status(403).json({ error: "Forbidden" });
    }

    await pool.query(
      "UPDATE users SET role = 'admin' WHERE user_id = $1",
      [user_id]
    );

    res.json({ success: true });

  } catch (err) {
    console.error("❌ promoteUser error:", err);
    res.status(500).json({ error: "Server error" });
  }
};

// =========================
// BAN / UNBAN USER
// =========================
exports.banUser = async (req, res) => {
  const { user_id, is_banned } = req.body;

  try {
    await pool.query(
      "UPDATE users SET is_banned = $1 WHERE user_id = $2",
      [is_banned, user_id]
    );

    res.json({ success: true });

  } catch (err) {
    console.error("❌ banUser error:", err);
    res.status(500).json({ error: "Server error" });
  }
};

// =========================
// VERIFY / UNVERIFY USER
// =========================
exports.verifyUser = async (req, res) => {
  const { user_id, is_verified } = req.body;

  try {
    await pool.query(
      "UPDATE users SET is_verified = $1 WHERE user_id = $2",
      [is_verified, user_id]
    );

    res.json({ success: true });

  } catch (err) {
    console.error("❌ verifyUser error:", err);
    res.status(500).json({ error: "Server error" });
  }
};

// =========================
// SYSTEM STATS (ANALYTICS)
// =========================
exports.getStats = async (req, res) => {
  try {
    const users = await pool.query(`SELECT COUNT(*) FROM users`);
    const workspaces = await pool.query(`SELECT COUNT(*) FROM workspaces`);
    const dashboards = await pool.query(`SELECT COUNT(*) FROM dashboards`);

    res.json({
      users: users.rows[0].count,
      workspaces: workspaces.rows[0].count,
      dashboards: dashboards.rows[0].count,
    });

  } catch (err) {
    console.error("❌ getStats error:", err);
    res.status(500).json({ error: "Server error" });
  }
};


// =========================
// GET ALL WORKSPACES
// =========================
exports.getWorkspaces = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT workspace_id, name, owner_user_id
      FROM workspaces
      ORDER BY workspace_id DESC
    `);

    res.json(result.rows); 
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
};


// =========================
// GET WORKSPACE MEMBERS
// =========================
exports.getWorkspaceMembers = async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(`
      SELECT 
        u.user_id,
        u.username,
        u.email,
        wm.role
      FROM workspace_members wm
      JOIN users u ON wm.user_id = u.user_id
      WHERE wm.workspace_id = $1
    `, [id]);

    res.json(result.rows);

  } catch (err) {
    console.error("❌ getWorkspaceMembers error:", err);
    res.status(500).json({ error: "Server error" });
  }
};