

const express = require("express");
const router = express.Router();
const { login, signup, updateLastActive } = require("../controllers/authController");
const { verifyToken, requireRole } = require("../middleware/authMiddleware");

router.get("/", (req, res) => {
  res.send("API running");
});


router.post("/login", login);
router.post("/signup", signup);
router.post("/user/activity", verifyToken, updateLastActive);

module.exports = router;


