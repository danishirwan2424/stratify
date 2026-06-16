const pool = require("../config/db");
const crypto = require("crypto");

// =========================
// GET SENT INVITES
// =========================
exports.getSentInvites = async (req, res) => {
  const { workspace_id } = req.params;
 
  try {
    const result = await pool.query(
      `SELECT * FROM workspace_invites WHERE workspace_id = $1`,
      [workspace_id]
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
};

// =========================
// ACCEPT INVITE
// =========================
exports.acceptInvite = async (req, res) => {
  const { token, user_id } = req.body;

  try {
    const invite = await pool.query(
      `SELECT * FROM workspace_invites WHERE token = $1`,
      [token]
    );

    if (invite.rows.length === 0) {
      return res.status(404).json({ error: "Invite not found" });
    }

    const inv = invite.rows[0];

    await pool.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [inv.workspace_id, user_id, inv.role]
    );

    await pool.query(
      `UPDATE workspace_invites SET status = 'accepted' WHERE token = $1`,
      [token]
    );

    res.json({ success: true });

  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
};

// =========================
// REJECT INVITE
// =========================
exports.rejectInvite = async (req, res) => {
  const { token } = req.body;

  try {
    await pool.query(
      `UPDATE workspace_invites SET status = 'rejected' WHERE token = $1`,
      [token]
    );

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
};

// =========================
// CREATE INVITE
// =========================
exports.createInvite = async (req, res) => {
  const { workspace_id, email, role, user_id, workspace_name } = req.body;

  // Use a transaction client from the pool to handle sequential inserts safely
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    let targetWorkspaceId = workspace_id;

    // 1. If no workspace ID exists yet, provision the parent workspace first
    if (!targetWorkspaceId) {
      const workspaceResult = await client.query(
        `
        INSERT INTO workspaces (name, owner_user_id, invited_email, created_at)
        VALUES ($1, $2, $3, NOW())
        RETURNING workspace_id
        `,
        [workspace_name || "My Workspace", user_id, email]
      );
      targetWorkspaceId = workspaceResult.rows[0].workspace_id;
    }

    // 2. Generate security validation token
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 3);

    // 3. Save the invitation bound to the actual valid workspace ID
    await client.query(
      `
      INSERT INTO workspace_invites 
      (workspace_id, email, role, token, expires_at, status, created_by)
      VALUES ($1, $2, $3, $4, $5, 'pending', $6)
      `,
      [targetWorkspaceId, email, role || "member", token, expiresAt, user_id]
    );

    await client.query("COMMIT");
    
    // Return the fresh ID so the frontend can track or redirect to it
    res.json({ success: true, workspace_id: targetWorkspaceId });

  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Invite processing pipeline failed:", err);
    res.status(500).send("Server error processing invitation.");
  } finally {
    client.release();
  }
};

// =========================
// INCOMING
// =========================
exports.getIncomingInvites = async (req, res) => {
  const { user_id } = req.params;

  try {
    const result = await pool.query(
      `
      SELECT 
        wi.*,
        u.username AS inviter_username,
        u.email AS inviter_email
      FROM workspace_invites wi
      JOIN users u ON wi.created_by = u.user_id
      WHERE wi.email = (
        SELECT email FROM users WHERE user_id = $1
      )
      AND wi.status = 'pending'
      ORDER BY wi.created_at DESC
      `,
      [user_id]
    );

    res.json(result.rows);

  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
};

// =========================
// SENT
// =========================
exports.getSentInvites = async (req, res) => {
  const { workspace_id, user_id } = req.params;

  try {
    const result = await pool.query(
      `
      SELECT *
      FROM workspace_invites
      WHERE workspace_id = $1
      AND created_by = $2
      ORDER BY created_at DESC
      `,
      [workspace_id, user_id]
    );

    res.json(result.rows);

  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
};

// =========================
// ACCEPT
// =========================
exports.acceptInvite = async (req, res) => {
  const { token, user_id } = req.body;

  try {
    const invite = await pool.query(
      `SELECT * FROM workspace_invites WHERE token = $1`,
      [token]
    );

    if (invite.rows.length === 0) {
      return res.status(404).json({ error: "Invite not found" });
    }

    const inv = invite.rows[0];

    await pool.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [inv.workspace_id, user_id, inv.role]
    );

    await pool.query(
      `UPDATE workspace_invites SET status = 'accepted' WHERE token = $1`,
      [token]
    );

    res.json({ success: true });

  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
};

// =========================
// REJECT
// =========================
exports.rejectInvite = async (req, res) => {
  const { token } = req.body;

  try {
    await pool.query(
      `UPDATE workspace_invites SET status = 'rejected' WHERE token = $1`,
      [token]
    );

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
};