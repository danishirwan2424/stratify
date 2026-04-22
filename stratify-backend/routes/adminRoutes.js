const express = require("express");
const router = express.Router();

const {
  getUsers,
  promoteUser,
  banUser,
  verifyUser,
  getStats,
} = require("../controllers/AdminController");

// USERS
router.get("/admin/users", getUsers);

// ACTIONS
router.post("/admin/promote", promoteUser);
router.post("/admin/ban", banUser);
router.post("/admin/verify", verifyUser);

// ANALYTICS
router.get("/admin/stats", getStats);

router.get("/admin/users", (req, res) => {
  console.log("🔥 HIT /admin/users");
  getUsers(req, res);
});

module.exports = router;