const express = require("express");
const router = express.Router();

const {
  createInvite,
  getIncomingInvites,
  getSentInvites,
  acceptInvite,
  rejectInvite
} = require("../controllers/inviteController");

router.post("/invite", createInvite);
router.get("/invites/incoming/:user_id", getIncomingInvites);
router.get("/invites/sent/:workspace_id/:user_id", getSentInvites);
router.post("/invite/accept", acceptInvite);
router.post("/invite/reject", rejectInvite);
 
module.exports = router;