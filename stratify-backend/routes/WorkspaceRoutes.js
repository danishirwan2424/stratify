const express = require("express");
const router = express.Router();
const { getWorkspaceMembers } = require("../controllers/WorkspaceController");
const { removeMember } = require("../controllers/WorkspaceController");

router.get("/workspaces/:workspace_id/members", getWorkspaceMembers);

router.delete("/workspaces/:workspace_id/members/:user_id", removeMember);

module.exports = router;