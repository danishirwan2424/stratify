const pool = require("../config/db");

exports.getWorkspaceMembers = async (req, res) => {
  const { workspace_id } = req.params;

  try {
    const result = await pool.query(
      `
      SELECT 
        wm.id,
        wm.workspace_id,
        wm.user_id,
        u.username,
        u.email,
        wm.role
      FROM workspace_members wm
      JOIN users u ON wm.user_id = u.user_id
      WHERE wm.workspace_id = $1
      ORDER BY wm.created_at ASC
      `,
      [workspace_id]
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
};

exports.removeMember = async (req, res) => {
  const { workspace_id, user_id } = req.params;

  try {
    // ❗ check if user is owner
    const checkOwner = await pool.query(
      `SELECT * FROM workspace_members 
       WHERE workspace_id = $1 AND user_id = $2 AND role = 'owner'`,
      [workspace_id, user_id]
    );

    if (checkOwner.rows.length > 0) {
      return res.status(400).json({ error: "Cannot remove workspace owner" });
    }

    // delete member
    await pool.query(
      `DELETE FROM workspace_members
       WHERE workspace_id = $1 AND user_id = $2`,
      [workspace_id, user_id]
    );

    res.json({ success: true });

  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
};